import { env } from "@/lib/env";

/** Email the owner (via Resend's HTTP API). Returns false when not configured or on failure; never throws. */
export async function notifyOwner(subject: string, text: string): Promise<boolean> {
  const key = env.notifyProviderKey, to = env.notifyToEmail;
  if (!key || !to) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from: env.notifyFromEmail, to: [to], subject, text }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
