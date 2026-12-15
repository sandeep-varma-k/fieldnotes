import { LANES } from "./lanes";
import type { PostingConfig } from "./schedule";

export type ParsedSettings = {
  lane_weights: Record<string, number>;
  nudge_threshold: number;
  weight_cap: number;
  timezone: string;
  posting_windows: PostingConfig;
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

function num(get: (k: string) => string, key: string, label: string, { min, max, int }: { min: number; max: number; int?: boolean }): number {
  const raw = get(key).trim();
  const n = Number(raw);
  if (raw === "" || !Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) throw new Error(`${label} must be ${int ? "a whole number" : "a number"} from ${min} to ${max}`);
  return n;
}

/** Validate the settings form. Throws a message the owner can read. */
export function parseSettingsForm(get: (k: string) => string, current: PostingConfig): ParsedSettings {
  const lane_weights = Object.fromEntries(LANES.map((l) => [l, num(get, `weight_${l}`, `The ${l} lane weight`, { min: 0, max: 10 })]));
  if (Object.values(lane_weights).every((w) => w === 0)) throw new Error("At least one lane weight must be above zero");

  const timezone = get("timezone").trim();
  try { new Intl.DateTimeFormat("en-US", { timeZone: timezone }); } catch { throw new Error(`"${timezone}" is not a valid time zone (try America/New_York)`); }

  const lo = num(get, "posts_lo", "Minimum posts per week", { min: 1, max: 7, int: true });
  const hi = num(get, "posts_hi", "Maximum posts per week", { min: 1, max: 7, int: true });
  if (lo > hi) throw new Error("Minimum posts per week cannot exceed the maximum");

  const windows = current.windows.map((w, i) => {
    const start = get(`w${i}_start`).trim(), end = get(`w${i}_end`).trim();
    if (!HHMM.test(start) || !HHMM.test(end)) throw new Error(`The ${w.name} window needs times like 08:00`);
    if (mins(start) > mins(end)) throw new Error(`The ${w.name} window must end after it starts`);
    return { name: w.name, start, end };
  });

  return {
    lane_weights,
    nudge_threshold: num(get, "nudge_threshold", "The nudge threshold", { min: 0, max: 50, int: true }),
    weight_cap: num(get, "weight_cap", "The weight cap", { min: 0.1, max: 10 }),
    timezone,
    posting_windows: {
      posts_per_week: [lo, hi],
      min_gap_days: num(get, "min_gap_days", "Days between posts", { min: 0, max: 14, int: true }),
      weekdays_only: get("weekdays_only") === "on",
      skip_us_holidays: get("skip_us_holidays") === "on",
      windows,
    },
  };
}
