export type PostingConfig = {
  posts_per_week: [number, number];
  min_gap_days: number; // empty days required between two posts
  windows: { name: string; start: string; end: string }[];
  weekdays_only: boolean;
  skip_us_holidays?: boolean;
};

// ---- calendar helpers (day numbers = days since 1970-01-01, in the owner's time zone)
const dayNum = (y: number, m: number, d: number) => Math.floor(Date.UTC(y, m - 1, d) / 86400000);
const weekdayOf = (n: number) => (((n + 4) % 7) + 7) % 7; // 0 = Sunday
const weekKey = (n: number) => Math.floor((n + 3) / 7); // Monday-start weeks

function parts(date: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
  const o: Record<string, number> = {};
  for (const p of f.formatToParts(date)) if (p.type !== "literal") o[p.type] = Number(p.value);
  return o;
}
export const localDayNum = (date: Date, tz: string) => { const p = parts(date, tz); return dayNum(p.year, p.month, p.day); };

function tzOffsetMs(date: Date, tz: string) {
  const p = parts(date, tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(date.getTime() / 1000) * 1000;
}
/** Wall-clock time in `tz` on a local day number -> UTC instant. */
export function zonedToUtc(n: number, hour: number, minute: number, tz: string): Date {
  const d = new Date(n * 86400000);
  const guess = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour, minute);
  let utc = guess - tzOffsetMs(new Date(guess), tz);
  utc = guess - tzOffsetMs(new Date(utc), tz);
  return new Date(utc);
}

function nthWeekday(y: number, m: number, wd: number, nth: number) {
  const first = dayNum(y, m, 1);
  return first + ((wd - weekdayOf(first) + 7) % 7) + (nth - 1) * 7;
}
function lastWeekday(y: number, m: number, wd: number) {
  const last = dayNum(y, m + 1, 1) - 1;
  return last - ((weekdayOf(last) - wd + 7) % 7);
}
export function usHolidays(y: number): Set<number> {
  const out = new Set<number>();
  for (const [m, d] of [[1, 1], [6, 19], [7, 4], [12, 25]]) {
    const n = dayNum(y, m, d);
    out.add(n);
    if (weekdayOf(n) === 6) out.add(n - 1); // observed Friday
    if (weekdayOf(n) === 0) out.add(n + 1); // observed Monday
  }
  out.add(nthWeekday(y, 1, 1, 3)); // MLK
  out.add(nthWeekday(y, 2, 1, 3)); // Presidents
  out.add(lastWeekday(y, 5, 1)); // Memorial
  out.add(nthWeekday(y, 9, 1, 1)); // Labor
  out.add(nthWeekday(y, 11, 4, 4)); // Thanksgiving
  return out;
}

const hash = (n: number) => { let h = n * 2654435761 % 4294967296; h ^= h >>> 13; return Math.abs(h); };
/** Posts allowed in a given week: a stable value between the configured low and high. */
const weekTarget = (key: number, [lo, hi]: [number, number]) => lo + (hash(key) % (hi - lo + 1));

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

export function assignSlot(opts: { now: Date; existing: Date[]; config: PostingConfig; timezone: string; hotTake?: boolean; rng?: () => number }): Date {
  const { now, existing, config, timezone: tz, hotTake = false, rng = Math.random } = opts;
  const today = localDayNum(now, tz);
  const taken = existing.map((d) => localDayNum(d, tz));
  const perWeek = new Map<number, number>();
  const weekdaysByWeek = new Map<number, Set<number>>();
  for (const n of taken) {
    perWeek.set(weekKey(n), (perWeek.get(weekKey(n)) ?? 0) + 1);
    (weekdaysByWeek.get(weekKey(n)) ?? weekdaysByWeek.set(weekKey(n), new Set()).get(weekKey(n))!).add(weekdayOf(n));
  }
  const holidays = new Map<number, Set<number>>();
  const isHoliday = (n: number) => {
    const y = new Date(n * 86400000).getUTCFullYear();
    if (!holidays.has(y)) holidays.set(y, usHolidays(y));
    return holidays.get(y)!.has(n);
  };
  const minLead = now.getTime() + 30 * 60_000;

  const timeOnDay = (n: number): Date | null => {
    const order = [...config.windows].sort(() => rng() - 0.5);
    for (const w of order) {
      const a = toMin(w.start), b = toMin(w.end);
      const minute = a + Math.floor(rng() * (Math.max(b, a) - a + 1));
      const t = zonedToUtc(n, Math.floor(minute / 60), minute % 60, tz);
      if (t.getTime() > minLead) return t;
    }
    return null;
  };

  // A hot take skips the weekly cap and weekday variety; the gap and calendar rules still apply.
  for (const strict of hotTake ? [false] : [true, false]) {
    for (let n = today; n <= today + 120; n++) {
      const wd = weekdayOf(n);
      if (config.weekdays_only && (wd === 0 || wd === 6)) continue;
      if (config.skip_us_holidays !== false && isHoliday(n)) continue;
      if (taken.some((t) => Math.abs(t - n) <= config.min_gap_days)) continue;
      if (strict) {
        const k = weekKey(n);
        if ((perWeek.get(k) ?? 0) >= weekTarget(k, config.posts_per_week)) continue;
        if (weekdaysByWeek.get(k - 1)?.has(wd)) continue; // vary weekdays week to week
      }
      const t = timeOnDay(n);
      if (t) return t;
    }
  }
  throw new Error("No open slot found in the next 120 days. Check the posting settings.");
}
