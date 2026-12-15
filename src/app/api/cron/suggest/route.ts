import { NextResponse, type NextRequest } from "next/server";
import { rejectUnlessCron } from "@/lib/cron";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnerId } from "@/lib/owner";
import { lowUsageEntries } from "@/lib/entries";
import { suggestPairings } from "@/lib/suggest";
import type { Lane } from "@/lib/lanes";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const MAX_SUGGESTIONS = 5;

async function run() {
  const db = createAdminClient();
  const userId = await getOwnerId(db);

  // Replace unused suggestions older than a week.
  await db.from("topic_suggestions").delete().eq("user_id", userId).eq("state", "new").lt("created_at", new Date(Date.now() - 7 * 86400_000).toISOString());
  const { count } = await db.from("topic_suggestions").select("*", { count: "exact", head: true }).eq("user_id", userId).eq("state", "new");
  const room = MAX_SUGGESTIONS - (count ?? 0);
  if (room <= 0) return { created: 0, reason: "already has five unused suggestions" };

  const entries = await lowUsageEntries(db, userId, 25);
  if (entries.length === 0) return { created: 0, reason: "no entries with spare usage" };

  const { data: items, error } = await db.from("digest_items").select("id, lane, title, summary").eq("user_id", userId).eq("state", "new").gte("fetched_at", new Date(Date.now() - 7 * 86400_000).toISOString()).order("relevance_score", { ascending: false, nullsFirst: false }).limit(30);
  if (error) throw new Error(error.message);

  // Entries already named in an unused suggestion are not offered again.
  const { data: open } = await db.from("topic_suggestions").select("entry_ids").eq("user_id", userId).eq("state", "new");
  const claimed = new Set((open ?? []).flatMap((o) => o.entry_ids as string[]));
  const pool = entries.filter((e) => !claimed.has(e.id));
  if (pool.length === 0) return { created: 0, reason: "all candidate entries already suggested" };

  const found = await suggestPairings(pool.map((e) => ({ id: e.id, lane: e.lane as Lane, raw_text: e.raw_text })), (items ?? []) as { id: string; lane: Lane; title: string; summary: string | null }[], room);
  if (found.length) {
    const { error: ie } = await db.from("topic_suggestions").insert(found.map((f) => ({ user_id: userId, ...f })));
    if (ie) throw new Error(ie.message);
  }
  return { created: found.length };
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
