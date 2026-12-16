import Link from "next/link";
import { findOpenInvite } from "@/lib/invites";
import { Wordmark } from "../logo";
import { sendCode, signIn, signUp, verifyCode } from "./actions";

type Params = { invite?: string; mode?: string; step?: string; email?: string; error?: string; notice?: string };

const ERRORS: Record<string, string> = {
  signin: "Sign-in failed. Check your email and password.",
  unconfirmed: "Confirm your email first. Use the link we sent when you created the account.",
  weak: "Password must be at least 8 characters.",
  invite: "This invite is invalid, expired or already used. Ask the owner for a new one.",
  send: "Could not send the email. Wait a minute and try again.",
  code: "That code is wrong or has expired. Check the latest email, or request a new one.",
  link: "That link is invalid or has expired. Request a new one.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { invite = "", mode: rawMode, step, email = "", error, notice } = await searchParams;
  const open = invite ? await findOpenInvite(invite) : null;
  const mode = rawMode === "signup" || rawMode === "code" ? rawMode : "signin";

  return (
    <main className="page page--narrow">
      <div className="login-brand"><Wordmark size={48} tagline /></div>
      <h1 className="sr-only">Sign in to Fieldnotes</h1>
      <nav className="auth-tabs" aria-label="Sign-in method">
        <Link className="auth-tabs__link" href="/login" aria-current={mode === "signin" ? "page" : undefined}>Password</Link>
        <Link className="auth-tabs__link" href="/login?mode=code" aria-current={mode === "code" ? "page" : undefined}>Email code</Link>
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

      {mode === "code" && step !== "verify" && (
        <form action={sendCode} className="form-stack">
          <p className="muted">We will email you a sign-in link and a code. No password needed.</p>
          <input name="email" type="email" placeholder="Email" aria-label="Email" required autoComplete="email" defaultValue={email} />
          <button type="submit" className="btn--primary">Email me a code</button>
        </form>
      )}

      {mode === "code" && step === "verify" && (
        <form action={verifyCode} className="form-stack">
          <p role="status" className="msg msg--info">We sent a code to {email}. Enter it below, or open the link in the email.</p>
          <input type="hidden" name="email" value={email} />
          <input name="token" inputMode="numeric" autoComplete="one-time-code" placeholder="Code from the email" aria-label="Code from the email" required />
          <button type="submit" className="btn--primary">Verify and sign in</button>
          <Link href={`/login?mode=code&email=${encodeURIComponent(email)}`}>Send a new code</Link>
        </form>
      )}

      {error && <p role="alert" className="msg msg--error">{ERRORS[error] ?? ERRORS.signin}</p>}
    </main>
  );
}
