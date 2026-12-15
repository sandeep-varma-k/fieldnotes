import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { exchangeCode, fetchMemberId } from "@/lib/linkedin";
import { encrypt } from "@/lib/crypto";
import { secretsMatch } from "@/lib/secret";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(new URL(`/?${q}`, env.appBaseUrl));
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state") ?? "";
  const expected = req.cookies.get("li_state")?.value ?? "";
  if (!code || !expected || !secretsMatch(state, expected)) return back("linkedin=error");

  try {
    const db = await createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return back("linkedin=error");
    const { accessToken, expiresAt } = await exchangeCode(code);
    const memberId = await fetchMemberId(accessToken);
    const { error } = await db.from("settings").update({
      linkedin_token_encrypted: encrypt(accessToken),
      linkedin_token_expires_at: expiresAt?.toISOString() ?? null,
      linkedin_member_id: memberId,
    }).eq("user_id", user.id);
    if (error) return back("linkedin=error");
    const res = back("linkedin=connected");
    res.cookies.delete({ name: "li_state", path: "/api/linkedin" });
    return res;
  } catch {
    return back("linkedin=error");
  }
}
