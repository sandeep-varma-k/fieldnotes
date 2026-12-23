import { env } from "@/lib/env";

export class LinkedInError extends Error {
  constructor(message: string, readonly status: number | null, readonly retryable: boolean) {
    super(message);
  }
}

export const LINKEDIN_SCOPE = "openid profile w_member_social";

export function authorizeUrl(state: string): string {
  const u = new URL("https://www.linkedin.com/oauth/v2/authorization");
  u.search = new URLSearchParams({
    response_type: "code",
    client_id: env.linkedinClientId,
    redirect_uri: env.linkedinRedirectUri,
    state,
    scope: LINKEDIN_SCOPE,
  }).toString();
  return u.toString();
}

export async function exchangeCode(code: string): Promise<{ accessToken: string; expiresAt: Date | null }> {
  const res = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: env.linkedinRedirectUri,
      client_id: env.linkedinClientId,
      client_secret: env.linkedinClientSecret,
    }),
  });
  if (!res.ok) throw new Error(`LinkedIn token exchange failed (${res.status})`);
  const j = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!j.access_token) throw new Error("LinkedIn returned no access token");
  return { accessToken: j.access_token, expiresAt: j.expires_in ? new Date(Date.now() + j.expires_in * 1000) : null };
}

/** Member id (OpenID `sub`), used as the post author. */
export async function fetchMemberId(accessToken: string): Promise<string> {
  const res = await fetch("https://api.linkedin.com/v2/userinfo", { signal: AbortSignal.timeout(15_000), headers: { authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error(`LinkedIn userinfo failed (${res.status})`);
  const j = (await res.json()) as { sub?: string };
  if (!j.sub) throw new Error("LinkedIn returned no member id");
  return j.sub;
}

/** LinkedIn's post text format treats these characters as markup; escape them so text posts verbatim. */
export function escapeCommentary(text: string): string {
  return text.replace(/([\\|{}@[\]()<>#*_~])/g, "\\$1");
}

export const MAX_POST_LENGTH = 3000;

/** A message the owner or Claude can act on when a post is over the limit, else null. */
export function tooLongMessage(body: string): string | null {
  if (body.length <= MAX_POST_LENGTH) return null;
  return `Post is ${body.length} characters; LinkedIn allows ${MAX_POST_LENGTH}. Shorten it by at least ${body.length - MAX_POST_LENGTH}.`;
}

/** Create a text post as the member. Returns the post id. */
export async function createTextPost(accessToken: string, memberId: string, body: string): Promise<string> {
  if (body.length > MAX_POST_LENGTH) throw new LinkedInError(`Post is ${body.length} characters; LinkedIn allows ${MAX_POST_LENGTH}`, null, false);
  let res: Response;
  try {
    res = await fetch("https://api.linkedin.com/rest/posts", {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
        "linkedin-version": env.linkedinApiVersion,
        "x-restli-protocol-version": "2.0.0",
      },
      body: JSON.stringify({
        author: `urn:li:person:${memberId}`,
        commentary: escapeCommentary(body),
        visibility: "PUBLIC",
        distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
      }),
    });
  } catch {
    // The request may have reached LinkedIn, so retrying could double-post.
    throw new LinkedInError("No response from LinkedIn; the post may or may not have been created. Check LinkedIn before rescheduling.", null, false);
  }
  if (res.status === 201) return res.headers.get("x-restli-id") ?? "unknown";
  const detail = (await res.text().catch(() => "")).slice(0, 300);
  throw new LinkedInError(`LinkedIn returned ${res.status}: ${detail}`, res.status, res.status === 429 || res.status >= 500);
}
