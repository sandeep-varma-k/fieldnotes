"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function field(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

// Where Supabase email links send the user back to. Uses the current host so it works locally and deployed.
async function confirmUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/auth/confirm`;
}

function back(params: Record<string, string>): never {
  redirect(`/login?${new URLSearchParams(params).toString()}`);
}

export async function signIn(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: field(formData, "email"),
    password: String(formData.get("password") ?? ""),
  });
  if (error) back({ error: error.code === "email_not_confirmed" ? "unconfirmed" : "signin" });
  redirect("/");
}

export async function signUp(formData: FormData) {
  const email = field(formData, "email");
  const password = String(formData.get("password") ?? "");
  const invite = field(formData, "invite");
  const keep = { mode: "signup", invite };
  if (!invite) back({ mode: "signup", error: "invite" });
  if (password.length < 8) back({ ...keep, error: "weak" });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // The database trigger accepts the sign-up only if this token matches an open invite for this email.
    options: { emailRedirectTo: await confirmUrl(), data: { invite_token: invite } },
  });
  if (error) back({ ...keep, error: error.code === "weak_password" ? "weak" : "invite" });
  // Email confirmation off: a session already exists. On: ask the user to confirm.
  if (data.session) redirect("/");
  back({ notice: "confirm", email });
}

export async function sendCode(formData: FormData) {
  const email = field(formData, "email");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: await confirmUrl(), shouldCreateUser: false },
  });
  // Same answer whether or not the email has an account, so this cannot be used to probe for accounts.
  if (error && (error.status === 429 || (error.status ?? 500) >= 500)) back({ mode: "code", error: "send" });
  back({ mode: "code", step: "verify", email });
}

export async function verifyCode(formData: FormData) {
  const email = field(formData, "email");
  const token = field(formData, "token").replace(/\s/g, "");
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) back({ mode: "code", step: "verify", email, error: "code" });
  redirect("/");
}
