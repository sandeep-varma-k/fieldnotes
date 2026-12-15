import type { SupabaseClient } from "@supabase/supabase-js";
import { LANES, type Lane } from "./lanes";

export type DigestItem = { id: string; title: string; url: string | null; summary: string | null; lane: Lane; relevance_score: number | null; origin: string; breaking?: boolean };

export const BREAKING_SCORE = 9;

/**
 * Split `total` slots across lanes by weight (largest remainder), cap each lane by the
 * items it has, hand unused slots to other lanes by weight, then shift one slot toward
 * each lane with breaking news (taken from the lowest-weight lane that can spare one).
 */
export function allocateSlots(weights: Record<Lane, number>, available: Record<Lane, number>, breaking: Record<Lane, number>, total = 9): Record<Lane, number> {
  const alloc = Object.fromEntries(LANES.map((l) => [l, 0])) as Record<Lane, number>;
  const sum = LANES.reduce((s, l) => s + Math.max(weights[l] ?? 0, 0), 0) || 1;
  const quota = LANES.map((l) => ({ l, q: (Math.max(weights[l] ?? 0, 0) / sum) * total }));
  quota.forEach((x) => (alloc[x.l] = Math.min(Math.floor(x.q), available[x.l])));
  const remainder = [...quota].sort((a, b) => b.q - Math.floor(b.q) - (a.q - Math.floor(a.q)));

  const fill = (order: Lane[]) => {
    let progressed = true;
    while (LANES.reduce((s, l) => s + alloc[l], 0) < total && progressed) {
      progressed = false;
      for (const l of order) {
        if (LANES.reduce((s, x) => s + alloc[x], 0) >= total) break;
        if (alloc[l] < available[l]) { alloc[l]++; progressed = true; }
      }
    }
  };
  fill(remainder.map((x) => x.l));

  const byWeightAsc = [...LANES].sort((a, b) => (weights[a] ?? 0) - (weights[b] ?? 0));
  for (const l of LANES) {
    const wanted = Math.min(breaking[l], available[l]);
    while (alloc[l] < wanted) {
      const donor = byWeightAsc.find((d) => d !== l && alloc[d] > 0 && breaking[d] < alloc[d]);
      if (!donor) break;
      alloc[donor]--;
      alloc[l]++;
    }
  }
  return alloc;
}

export async function weeklyDigest(db: SupabaseClient, userId: string, total = 9): Promise<DigestItem[]> {
  const since = new Date(Date.now() - 7 * 86400_000).toISOString();
  const [{ data: items, error }, { data: s }] = await Promise.all([
    db.from("digest_items").select("id, title, url, summary, lane, relevance_score, origin").eq("user_id", userId).eq("state", "new").gte("fetched_at", since).order("relevance_score", { ascending: false, nullsFirst: false }).limit(300),
    db.from("settings").select("lane_weights").eq("user_id", userId).single(),
  ]);
  if (error) throw new Error(`digest: ${error.message}`);
  const rows = (items ?? []).map((i) => ({ ...i, breaking: (i.relevance_score ?? 0) >= BREAKING_SCORE })) as DigestItem[];
  const zero = () => Object.fromEntries(LANES.map((l) => [l, 0])) as Record<Lane, number>;
  const available = zero(), breaking = zero();
  rows.forEach((r) => { available[r.lane]++; if (r.breaking) breaking[r.lane]++; });
  const alloc = allocateSlots({ ...zero(), ...(s?.lane_weights as Record<Lane, number>) }, available, breaking, total);
  return LANES.flatMap((l) => rows.filter((r) => r.lane === l).slice(0, alloc[l])).sort((a, b) => (b.relevance_score ?? 0) - (a.relevance_score ?? 0));
}
