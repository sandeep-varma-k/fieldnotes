import type { SupabaseClient } from "@supabase/supabase-js";

export type Usage = { draft_weight: number; published_weight: number };
const DRAFT_STATUSES = new Set(["needs_review", "approved", "scheduled"]);

/** Computed, never stored. Discarded drafts contribute nothing. */
export async function usageFor(db: SupabaseClient, userId: string, entryIds?: string[]): Promise<Map<string, Usage>> {
  let q = db.from("draft_entries").select("entry_id, weight, drafts!inner(status)").eq("user_id", userId);
  if (entryIds) {
    if (entryIds.length === 0) return new Map();
    q = q.in("entry_id", entryIds);
  }
  const { data, error } = await q;
  if (error) throw new Error(`Could not compute usage: ${error.message}`);
  const map = new Map<string, Usage>();
  for (const row of (data ?? []) as unknown as { entry_id: string; weight: number; drafts: { status: string } | { status: string }[] }[]) {
    const status = (Array.isArray(row.drafts) ? row.drafts[0] : row.drafts)?.status;
    const u = map.get(row.entry_id) ?? { draft_weight: 0, published_weight: 0 };
    if (status === "published") u.published_weight += Number(row.weight);
    else if (DRAFT_STATUSES.has(status)) u.draft_weight += Number(row.weight);
    map.set(row.entry_id, u);
  }
  return map;
}

export const usageOf = (m: Map<string, Usage>, id: string): Usage =>
  m.get(id) ?? { draft_weight: 0, published_weight: 0 };
