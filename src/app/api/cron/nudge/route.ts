import { NextResponse, type NextRequest } from "next/server";
import { rejectUnlessCron } from "@/lib/cron";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnerId } from "@/lib/owner";
import { notifyOwner } from "@/lib/notify";
import { localDayNum } from "@/lib/schedule";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

async function run() {
  const db = createAdminClient();
  const userId = await getOwnerId(db);
  const { data: s } = await db.from("settings").select("nudge_threshold, timezone, last_nudge_at").eq("user_id", userId).single();
  const now = new Date();

  // At most one nudge per local day.
  if (s!.last_nudge_at && localDayNum(new Date(s!.last_nudge_at), s!.timezone) === localDayNum(now, s!.timezone)) return { sent: false, reason: "already nudged today" };

  const { count } = await db.from("queue_slots").select("*", { count: "exact", head: true }).eq("user_id", userId).in("publish_status", ["pending", "publishing"]);
  const scheduled = count ?? 0;
  if (scheduled >= s!.nudge_threshold) return { sent: false, reason: "queue is healthy", scheduled };

  const { data: sugg } = await db.from("topic_suggestions").select("angle, digest_items(title)").eq("user_id", userId).eq("state", "new").order("created_at", { ascending: false }).limit(2);
  const lines = (sugg ?? []).map((x) => {
    const d = (Array.isArray(x.digest_items) ? x.digest_items[0] : x.digest_items) as { title: string } | null;
    return `- ${x.angle}${d ? ` (news hook: ${d.title})` : ""}`;
  });
  const text = [
    `You have ${scheduled} post${scheduled === 1 ? "" : "s"} scheduled (your threshold is ${s!.nudge_threshold}).`,
    "",
    lines.length ? "Ideas ready to talk through:\n" + lines.join("\n") : "Start a LinkedIn session in Claude and the brief will suggest topics.",
    "",
    `Review drafts: ${env.appBaseUrl}/drafts`,
  ].join("\n");

  const sent = await notifyOwner("Fieldnotes: your post queue is running low", text);
  if (sent) await db.from("settings").update({ last_nudge_at: now.toISOString() }).eq("user_id", userId);
  return { sent, scheduled, suggestions: lines.length, ...(sent ? {} : { reason: "email not configured or failed" }) };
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
