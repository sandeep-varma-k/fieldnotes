import { createClient } from "@/lib/supabase/server";
import { usageFor, usageOf } from "@/lib/usage";
import { LANE_LABELS, type Lane } from "@/lib/lanes";
import { Nav } from "../nav";

export default async function EntriesPage() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  const { data: entries } = await db.from("entries").select("*").order("created_at", { ascending: false }).limit(100);
  const usage = await usageFor(db, user!.id, (entries ?? []).map((e) => e.id));

  return (
    <main className="page">
      <Nav />
      <h1>Entries</h1>
      {!entries?.length && <p className="msg msg--info">No entries yet. Tell Claude an experience or idea.</p>}
      {entries?.map((e) => {
        const u = usageOf(usage, e.id);
        return (
          <article key={e.id} className="card">
            <div className="card__meta">
              <span>{e.entry_date}</span>
              <span className="badge badge--lane">{LANE_LABELS[e.lane as Lane]}</span>
              <span className="badge">use: {e.suggested_use}</span>
              {e.tags.length ? <span>{e.tags.join(", ")}</span> : null}
            </div>
            <p className="pre card__body">{e.raw_text}</p>
            <small className="card__foot">In drafts: {u.draft_weight.toFixed(2)} · Published: {u.published_weight.toFixed(2)}</small>
          </article>
        );
      })}
    </main>
  );
}
