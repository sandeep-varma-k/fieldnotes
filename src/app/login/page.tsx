import Link from "next/link";
import { sendCode, signIn, signUp, verifyCode } from "./actions";

type Params = { mode?: string; step?: string; email?: string; error?: string; notice?: string };

const ERRORS: Record<string, string> = {
  signin: "Sign-in failed. Check your email and password.",
  unconfirmed: "Confirm your email first. Use the link we sent when you created the account.",
  signup: "Could not create the account. Try again, or sign in if you already have one.",
  weak: "Password must be at least 8 characters.",
  disabled: "New accounts are turned off for this app.",
  send: "Could not send the email. Wait a minute and try again.",
  code: "That code is wrong or has expired. Check the latest email, or request a new one.",
  link: "That link is invalid or has expired. Request a new one.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { mode: rawMode, step, email = "", error, notice } = await searchParams;
  const mode = rawMode === "signup" || rawMode === "code" ? rawMode : "signin";

  return (
    <main className="page page--narrow">
      <h1>Fieldnotes</h1>
      <nav className="nav" aria-label="Sign-in method">
        <Link className="nav__link" href="/login" aria-current={mode === "signin" ? "page" : undefined}>Password</Link>
        <Link className="nav__link" href="/login?mode=code" aria-current={mode === "code" ? "page" : undefined}>Email code</Link>
        <Link className="nav__link" href="/login?mode=signup" aria-current={mode === "signup" ? "page" : undefined}>Create account</Link>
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

      {mode === "signup" && (
        <form action={signUp} className="form-stack">
          <input name="email" type="email" placeholder="Email" aria-label="Email" required autoComplete="email" />
          <input name="password" type="password" placeholder="Password (8+ characters)" aria-label="Password" required minLength={8} autoComplete="new-password" />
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
