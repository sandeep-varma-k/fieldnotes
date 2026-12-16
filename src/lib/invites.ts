import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnerId } from "@/lib/owner";

export const hashToken = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");
export const newToken = () => randomBytes(24).toString("base64url");

/** True when `userId` is the owner (the first user), the only one allowed to manage invites. */
export async function isOwner(userId: string): Promise<boolean> {
  try {
    return (await getOwnerId(createAdminClient())) === userId;
  } catch {
    return false;
  }
}

/** Look up a usable invite by its raw token (for prefilling the sign-up form). */
export async function findOpenInvite(token: string): Promise<{ email: string } | null> {
  if (!token) return null;
  const { data } = await createAdminClient()
    .from("invites")
    .select("email")
    .eq("token_hash", hashToken(token))
    .is("used_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  return data ? { email: data.email as string } : null;
}
