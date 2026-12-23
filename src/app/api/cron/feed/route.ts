import { NextResponse, type NextRequest } from "next/server";
import { rejectUnlessCron } from "@/lib/cron";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnerId } from "@/lib/owner";
import { fetchFeed, type FeedItem } from "@/lib/feed";
import { rankItems } from "@/lib/rank";
import type { Lane } from "@/lib/lanes";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PER_SOURCE = 8;
const MAX_NEW = 40; // keeps the AI step and the job light on Vercel Hobby
const URL_BATCH = 25;
const MAX_AGE_MS = 7 * 86400_000;

const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

async function run() {
  const db = createAdminClient();
  const userId = await getOwnerId(db);

  const { data: sources, error } = await db.from("sources").select("id, name, url, lane").eq("user_id", userId).eq("active", true).not("url", "is", null);
  if (error) throw new Error(error.message);

  const failures: { source: string; error: string }[] = [];
  const fetched = await Promise.all(
    (sources ?? []).map(async (s) => {
      try {
        const items = await fetchFeed(s.url!);
        const fresh = items.filter((i) => !i.publishedAt || Date.now() - +i.publishedAt < MAX_AGE_MS).slice(0, PER_SOURCE);
        return fresh.map((i) => ({ ...i, source: s }));
      } catch (e) {
        failures.push({ source: s.name, error: e instanceof Error ? e.message : "failed" });
        return [] as (FeedItem & { source: { id: string; name: string; lane: Lane } })[];
      }
    }),
  );
  const candidates = fetched.flat();
  if (candidates.length === 0) return { sources: sources?.length ?? 0, stored: 0, failures };

  // Drop duplicates: by URL against everything stored (URLs are unique forever, and a feed
  // can repeat an old or undated item), and by normalized title against the last 30 days.
  const urls = [...new Set(candidates.map((c) => c.url))];
  const seenUrls = new Set<string>();
  for (let i = 0; i < urls.length; i += URL_BATCH) { // batched to keep the query string short
    const { data: hits, error: ue } = await db.from("digest_items").select("url").eq("user_id", userId).in("url", urls.slice(i, i + URL_BATCH));
    if (ue) throw new Error(ue.message);
    hits?.forEach((h) => seenUrls.add(h.url));
  }
  const { data: recent, error: te } = await db.from("digest_items").select("title").eq("user_id", userId).gte("fetched_at", new Date(Date.now() - 30 * 86400_000).toISOString());
  if (te) throw new Error(te.message);
  const seenTitles = new Set((recent ?? []).map((e) => norm(e.title)));
  const fresh = candidates.filter((c) => {
    const t = norm(c.title);
    if (seenUrls.has(c.url) || seenTitles.has(t)) return false;
    seenUrls.add(c.url);
    seenTitles.add(t);
    return true;
  }).slice(0, MAX_NEW);
  if (fresh.length === 0) return { sources: sources?.length ?? 0, stored: 0, failures };

  let ranking = new Map<string, { lane: Lane; score: number }>();
  let rankError: string | undefined;
  try {
    ranking = await rankItems(fresh.map((c, i) => ({ id: String(i), title: c.title, summary: c.summary, sourceLane: c.source.lane })));
  } catch (e) {
    rankError = e instanceof Error ? e.message : "ranking failed"; // store unscored rather than lose the items
  }

  const rows = fresh.map((c, i) => {
    const r = ranking.get(String(i));
    return { user_id: userId, source_id: c.source.id, origin: "feed", title: c.title, url: c.url, summary: c.summary || null, lane: r?.lane ?? c.source.lane, relevance_score: r?.score ?? null };
  });
  const { error: insErr } = await db.from("digest_items").insert(rows);
  if (insErr) throw new Error(insErr.message);
  return { sources: sources?.length ?? 0, stored: rows.length, failures, rankError };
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

// cronjob.org can be set to GET or POST.
export const GET = POST;
