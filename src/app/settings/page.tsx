import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { LANES, LANE_LABELS } from "@/lib/lanes";
import { parseSettingsForm } from "@/lib/settings-form";
import type { PostingConfig } from "@/lib/schedule";
import { InstallApp } from "../pwa";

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

  return (
    <main className="page">
      <h1>Settings</h1>
      {saved && <p role="status" className="msg msg--ok">Saved.</p>}
      {error && <p role="alert" className="msg msg--error">{error}</p>}
      <section className="card">
        <h2>Install app</h2>
        <InstallApp />
      </section>
      <form action={save} className="card">
        <h2>Lane weights</h2>
        <p className="muted"><small>Higher means more of the weekly digest. Delivery and people leadership carry the most by default.</small></p>
        {LANES.map((l) => (
          <label key={l} className="field field--inline">{LANE_LABELS[l]} <input name={`weight_${l}`} type="number" step="0.5" min="0" max="10" defaultValue={s!.lane_weights[l]} required className="input--short" /></label>
        ))}

        <h2>Posting</h2>
        <label className="field field--inline">Time zone <input name="timezone" defaultValue={s!.timezone} required /></label>
        <label className="field field--inline">Posts per week <input name="posts_lo" type="number" min="1" max="7" defaultValue={cfg.posts_per_week[0]} className="input--short" /> to <input name="posts_hi" type="number" min="1" max="7" defaultValue={cfg.posts_per_week[1]} className="input--short" /></label>
        <label className="field field--inline">Empty days between posts <input name="min_gap_days" type="number" min="0" max="14" defaultValue={cfg.min_gap_days} className="input--short" /></label>
        <label className="field field--inline"><input name="weekdays_only" type="checkbox" defaultChecked={cfg.weekdays_only} /> Weekdays only</label>
        <label className="field field--inline"><input name="skip_us_holidays" type="checkbox" defaultChecked={cfg.skip_us_holidays !== false} /> Skip US federal holidays</label>
        {cfg.windows.map((w, i) => (
          <div key={w.name} className="field field--inline">
            <span className="badge">{w.name}</span>
            <input name={`w${i}_start`} defaultValue={w.start} pattern="([01]\d|2[0-3]):[0-5]\d" className="input--short" /> to <input name={`w${i}_end`} defaultValue={w.end} pattern="([01]\d|2[0-3]):[0-5]\d" className="input--short" />
          </div>
        ))}

        <h2>Queue and reuse</h2>
        <label className="field field--inline">Nudge when scheduled posts fall below <input name="nudge_threshold" type="number" min="0" max="50" defaultValue={s!.nudge_threshold} className="input--short" /></label>
        <label className="field field--inline">Entry weight cap <input name="weight_cap" type="number" step="0.1" min="0.1" max="10" defaultValue={Number(s!.weight_cap)} className="input--short" /></label>
        <p className="muted"><small>An entry whose published weight reaches the cap is skipped in suggestions.</small></p>
        <button type="submit" className="btn--primary">Save settings</button>
      </form>
    </main>
  );
}
