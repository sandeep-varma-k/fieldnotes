"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken, isOwner, newToken } from "@/lib/invites";

async function requireOwner() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user || !(await isOwner(user.id))) throw new Error("Only the owner can manage invites");
  return user;
}

/** Creates an invite and redirects back with the one-time token so the owner can copy the link. */
export async function createInvite(formData: FormData) {
  const user = await requireOwner();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect("/invites?error=email");

  const token = newToken();
  const { error } = await createAdminClient().from("invites").insert({
    email,
    token_hash: hashToken(token),
    created_by: user.id,
  });
  if (error) redirect("/invites?error=save");
  revalidatePath("/invites");
  redirect(`/invites?new=${encodeURIComponent(token)}&to=${encodeURIComponent(email)}`);
}

export async function revokeInvite(formData: FormData) {
  await requireOwner();
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid invite id");
  await createAdminClient().from("invites").update({ revoked_at: new Date().toISOString() }).eq("id", id).is("used_at", null);
  revalidatePath("/invites");
}
