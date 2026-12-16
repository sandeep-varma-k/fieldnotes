import Link from "next/link";
import { findOpenInvite } from "@/lib/invites";
import { Wordmark } from "../logo";
import { sendCode, signIn, signUp } from "./actions";

type Params = { invite?: string; mode?: string; email?: string; error?: string; notice?: string };

const ERRORS: Record<string, string> = {
  signin: "Sign-in failed. Check your email and password.",
  unconfirmed: "Confirm your email first. Use the link we sent when you created the account.",
  weak: "Password must be at least 8 characters.",
  invite: "This invite is invalid, expired or already used. Ask the owner for a new one.",
  send: "Could not send the email. Wait a minute and try again.",
  limit: "Too many emails sent recently (Supabase limits this to a few per hour). Sign in with your password, or try again later.",
  link: "That link is invalid or has expired. Request a new one.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { invite = "", mode: rawMode, email = "", error, notice } = await searchParams;
  const open = invite ? await findOpenInvite(invite) : null;
  const mode = rawMode === "signup" || rawMode === "code" ? rawMode : "signin";

  return (
    <main className="page page--narrow">
      <div className="login-brand"><Wordmark size={48} tagline /></div>
      <h1 className="sr-only">Sign in to Fieldnotes</h1>
      <nav className="auth-tabs" aria-label="Sign-in method">
        <Link className="auth-tabs__link" href="/login" aria-current={mode === "signin" ? "page" : undefined}>Password</Link>
        <Link className="auth-tabs__link" href="/login?mode=code" aria-current={mode === "code" ? "page" : undefined}>Email link</Link>
        <Link className="auth-tabs__link" href="/login?mode=signup" aria-current={mode === "signup" ? "page" : undefined}>Create account</Link>
      </nav>

      {notice === "confirm" && (
        <p role="status" className="msg msg--ok">Account created. We emailed {email || "you"} a confirmation link. Open it to finish, then sign in.</p>
      )}

      {mode === "signin" && (
        <form action={signIn} className="form-stack">
          <input name="email" type="email" placeholder="Email" aria-label="Email" required autoComplete="username" />
          <input name="password" type="password" placeholder="Password" aria-label="Password" required autoComplete="current-password" />
          <button type="submit" className="btn--primary">Sign in</button>
        </form>
      )}

      {mode === "signup" && !open && (
        <p role="status" className="msg msg--info">Fieldnotes is invite only. If you know the owner, ask them for an invite link.</p>
      )}
      {mode === "signup" && open && (
        <form action={signUp} className="form-stack">
          <input type="hidden" name="invite" value={invite} />
          <input name="email" type="email" aria-label="Email" required autoComplete="email" defaultValue={open.email} readOnly />
          <input name="password" type="password" placeholder="Choose a password (8+ characters)" aria-label="Password" required minLength={8} autoComplete="new-password" />
          <button type="submit" className="btn--primary">Create account</button>
        </form>
      )}

      {mode === "code" && notice === "sent" && (
        <div className="form-stack">
          <p role="status" className="msg msg--ok">If {email} has an account, we sent a sign-in link to it. Open the link in this same browser to sign in.</p>
          <Link href={`/login?mode=code&email=${encodeURIComponent(email)}`}>Send a new link</Link>
        </div>
      )}
      {mode === "code" && notice !== "sent" && (
        <form action={sendCode} className="form-stack">
          <p className="muted">We will email you a sign-in link. No password needed.</p>
          <input name="email" type="email" placeholder="Email" aria-label="Email" required autoComplete="email" defaultValue={email} />
          <button type="submit" className="btn--primary">Email me a sign-in link</button>
        </form>
      )}

      {error && <p role="alert" className="msg msg--error">{ERRORS[error] ?? ERRORS.signin}</p>}
    </main>
  );
}
