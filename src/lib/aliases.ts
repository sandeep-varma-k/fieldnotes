import type { SupabaseClient } from "@supabase/supabase-js";
import type { AliasType } from "./lanes";

export type AliasRow = { real_name: string; alias: string; type: AliasType };

const PERSON_POOL = [
  "Jordan", "Riley", "Casey", "Morgan", "Taylor", "Avery", "Quinn", "Rowan", "Sage", "Reese",
  "Drew", "Blake", "Harper", "Emerson", "Finley", "Hayden", "Kendall", "Logan", "Parker", "Skyler",
];
const LABELS: Record<Exclude<AliasType, "person">, string> = {
  company: "Company", team: "Team", project: "Project", other: "Item",
};

function letterSuffix(i: number): string {
  return i < 26 ? String.fromCharCode(65 + i) : String(i + 1);
}

export function nextAlias(type: AliasType, used: Set<string>): string {
  const taken = new Set([...used].map((a) => a.toLowerCase()));
  if (type === "person") {
    const free = PERSON_POOL.find((n) => !taken.has(n.toLowerCase()));
    if (free) return free;
    for (let i = 1; ; i++) if (!taken.has(`person ${i}`)) return `Person ${i}`;
  }
  for (let i = 0; ; i++) {
    const candidate = `${LABELS[type]} ${letterSuffix(i)}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Real names from the alias map that still appear in the text (whole-word, case-insensitive). */
export function findLeaks(text: string, aliases: AliasRow[]): AliasRow[] {
  return aliases.filter((a) => {
    const name = a.real_name.trim();
    if (name.length < 2) return false;
    return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, "iu").test(text);
  });
}

export async function loadAliases(db: SupabaseClient, userId: string): Promise<AliasRow[]> {
  const { data, error } = await db.from("aliases").select("real_name, alias, type").eq("user_id", userId);
  if (error) throw new Error(`Could not load aliases: ${error.message}`);
  return (data ?? []) as AliasRow[];
}

export async function resolveAlias(db: SupabaseClient, userId: string, realName: string, type: AliasType) {
  const name = realName.trim();
  if (!name) throw new Error("real_name is required");
  for (let attempt = 0; attempt < 3; attempt++) {
    const all = await loadAliases(db, userId);
    const hit = all.find((a) => a.type === type && a.real_name.toLowerCase() === name.toLowerCase());
    if (hit) return { alias: hit.alias, created: false };
    const alias = nextAlias(type, new Set(all.map((a) => a.alias)));
    const { error } = await db.from("aliases").insert({ user_id: userId, real_name: name, alias, type });
    if (!error) return { alias, created: true };
    if (error.code !== "23505") throw new Error(`Could not save alias: ${error.message}`);
    // Unique violation: another call won the race; loop and re-read.
  }
  throw new Error("Could not resolve alias after retries");
}

/** Throws a message for Claude when text still contains a known real name. */
export async function assertNoLeaks(db: SupabaseClient, userId: string, text: string) {
  const leaks = findLeaks(text, await loadAliases(db, userId));
  if (leaks.length) {
    const list = leaks.map((l) => `"${l.real_name}" (${l.type}) -> use "${l.alias}"`).join("; ");
    throw new Error(`Not saved: the text still contains real names. Replace them and try again: ${list}`);
  }
}
