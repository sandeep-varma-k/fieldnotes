import type { SupabaseClient } from "@supabase/supabase-js";
import { usageFor, usageOf } from "./usage";

/** Active entries with the lowest combined draft and published weight; skips entries at the cap. */
export async function lowUsageEntries(db: SupabaseClient, userId: string, limit: number) {
  const { data: s } = await db.from("settings").select("weight_cap").eq("user_id", userId).single();
  const cap = Number(s?.weight_cap ?? 1);
  const { data, error } = await db
    .from("entries")
    .select("id, raw_text, lane, tags, suggested_use, entry_date")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`entries: ${error.message}`);
  const usage = await usageFor(db, userId, (data ?? []).map((e) => e.id));
  return (data ?? [])
    .map((e) => ({ ...e, ...usageOf(usage, e.id) }))
    .filter((e) => e.published_weight < cap)
    .sort((a, b) => a.published_weight + a.draft_weight - (b.published_weight + b.draft_weight))
    .slice(0, limit);
}
