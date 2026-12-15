import { NextResponse, type NextRequest } from "next/server";
import { rejectUnlessCron } from "@/lib/cron";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnerId } from "@/lib/owner";
import { notifyOwner } from "@/lib/notify";
import { localDayNum } from "@/lib/schedule";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
const WARN_DAYS = 7;

async function run() {
  const db = createAdminClient();
  const userId = await getOwnerId(db);
  const { data: s } = await db.from("settings").select("linkedin_member_id, linkedin_token_expires_at, timezone, last_token_warning_at").eq("user_id", userId).single();
  if (!s!.linkedin_member_id) return { warned: false, reason: "LinkedIn not connected" };
  if (!s!.linkedin_token_expires_at) return { warned: false, reason: "no expiry recorded" };

  const now = new Date();
  const expires = new Date(s!.linkedin_token_expires_at);
  const daysLeft = Math.floor((expires.getTime() - now.getTime()) / 86400_000);
  if (daysLeft > WARN_DAYS) return { warned: false, daysLeft };
  if (s!.last_token_warning_at && localDayNum(new Date(s!.last_token_warning_at), s!.timezone) === localDayNum(now, s!.timezone)) return { warned: false, reason: "already warned today", daysLeft };

  const when = expires.toLocaleDateString("en-US", { timeZone: s!.timezone, month: "long", day: "numeric", year: "numeric" });
  const text = daysLeft < 0
    ? `Your LinkedIn token expired on ${when}. Scheduled posts will fail until you reconnect.`
    : `Your LinkedIn token expires on ${when} (${daysLeft} day${daysLeft === 1 ? "" : "s"} left). Reconnect before then so publishing does not fail.`;
  const sent = await notifyOwner("Fieldnotes: reconnect LinkedIn", `${text}\n\nReconnect: ${env.appBaseUrl}/api/linkedin/connect`);
  if (sent) await db.from("settings").update({ last_token_warning_at: now.toISOString() }).eq("user_id", userId);
  return { warned: sent, daysLeft, ...(sent ? {} : { reason: "email not configured or failed" }) };
}

export async function POST(req: NextRequest) {
  const rejected = rejectUnlessCron(req);
  if (rejected) return rejected;
  try {
    return NextResponse.json(await run());
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}
export const GET = POST;
