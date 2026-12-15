import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { LANES, LANE_LABELS } from "@/lib/lanes";
import { parseSettingsForm } from "@/lib/settings-form";
import type { PostingConfig } from "@/lib/schedule";
import { Nav } from "../nav";

async function save(fd: FormData) {
  "use server";
  const db = await createClient();
  const { data: s } = await db.from("settings").select("posting_windows").single();
  let target = "/settings?saved=1";
  try {
    const p = parseSettingsForm((k) => String(fd.get(k) ?? ""), s!.posting_windows as PostingConfig);
    const { error } = await db.from("settings").update(p).not("id", "is", null);
    if (error) throw new Error(error.message);
  } catch (e) {
    target = `/settings?error=${encodeURIComponent(e instanceof Error ? e.message : "Could not save")}`;
  }
  revalidatePath("/settings");
  redirect(target);
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { saved, error } = await searchParams;
  const db = await createClient();
  const { data: s } = await db.from("settings").select("*").single();
  const cfg = s!.posting_windows as PostingConfig;
  const row = { display: "flex", gap: "0.5rem", alignItems: "center", margin: "0.4rem 0", flexWrap: "wrap" } as const;

  return (
    <main>
      <Nav />
      <h1>Settings</h1>
      {saved && <p role="status">Saved.</p>}
      {error && <p role="alert">{error}</p>}
      <form action={save}>
        <h2>Lane weights</h2>
        <p><small>Higher means more of the weekly digest. Delivery and people leadership carry the most by default.</small></p>
        {LANES.map((l) => (
          <label key={l} style={row}>{LANE_LABELS[l]} <input name={`weight_${l}`} type="number" step="0.5" min="0" max="10" defaultValue={s!.lane_weights[l]} required style={{ width: 70 }} /></label>
        ))}

        <h2>Posting</h2>
        <label style={row}>Time zone <input name="timezone" defaultValue={s!.timezone} required /></label>
        <label style={row}>Posts per week <input name="posts_lo" type="number" min="1" max="7" defaultValue={cfg.posts_per_week[0]} style={{ width: 60 }} /> to <input name="posts_hi" type="number" min="1" max="7" defaultValue={cfg.posts_per_week[1]} style={{ width: 60 }} /></label>
        <label style={row}>Empty days between posts <input name="min_gap_days" type="number" min="0" max="14" defaultValue={cfg.min_gap_days} style={{ width: 60 }} /></label>
        <label style={row}><input name="weekdays_only" type="checkbox" defaultChecked={cfg.weekdays_only} /> Weekdays only</label>
        <label style={row}><input name="skip_us_holidays" type="checkbox" defaultChecked={cfg.skip_us_holidays !== false} /> Skip US federal holidays</label>
        {cfg.windows.map((w, i) => (
          <div key={w.name} style={row}>
            <span style={{ minWidth: 70 }}>{w.name}</span>
            <input name={`w${i}_start`} defaultValue={w.start} pattern="([01]\d|2[0-3]):[0-5]\d" style={{ width: 70 }} /> to <input name={`w${i}_end`} defaultValue={w.end} pattern="([01]\d|2[0-3]):[0-5]\d" style={{ width: 70 }} />
          </div>
        ))}

        <h2>Queue and reuse</h2>
        <label style={row}>Nudge when scheduled posts fall below <input name="nudge_threshold" type="number" min="0" max="50" defaultValue={s!.nudge_threshold} style={{ width: 60 }} /></label>
        <label style={row}>Entry weight cap <input name="weight_cap" type="number" step="0.1" min="0.1" max="10" defaultValue={Number(s!.weight_cap)} style={{ width: 70 }} /></label>
        <p><small>An entry whose published weight reaches the cap is skipped in suggestions.</small></p>
        <button type="submit">Save settings</button>
      </form>
    </main>
  );
}
