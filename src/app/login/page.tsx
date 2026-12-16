import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Wordmark } from "../logo";

async function signIn(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (error) redirect("/login?error=1");
  redirect("/");
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="page page--narrow">
      <div className="login-brand"><Wordmark size={48} tagline /></div>
      <h1 className="sr-only">Sign in to Fieldnotes</h1>
      <form action={signIn} className="form-stack">
        <input name="email" type="email" placeholder="Email" aria-label="Email" required autoComplete="username" />
        <input name="password" type="password" placeholder="Password" aria-label="Password" required autoComplete="current-password" />
        <button type="submit" className="btn--primary">Sign in</button>
        {error && <p role="alert" className="msg msg--error">Sign-in failed. Check your email and password.</p>}
      </form>
    </main>
  );
}
