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
    <main>
      <Nav />
      <h1>Entries</h1>
      {!entries?.length && <p>No entries yet. Tell Claude an experience or idea.</p>}
      {entries?.map((e) => {
        const u = usageOf(usage, e.id);
        return (
          <article key={e.id} style={{ borderBottom: "1px solid #ddd", padding: "0.75rem 0" }}>
            <small>
              {e.entry_date} · {LANE_LABELS[e.lane as Lane]} · use: {e.suggested_use}
              {e.tags.length ? ` · ${e.tags.join(", ")}` : ""}
            </small>
            <p style={{ whiteSpace: "pre-wrap" }}>{e.raw_text}</p>
            <small>In drafts: {u.draft_weight.toFixed(2)} · Published: {u.published_weight.toFixed(2)}</small>
          </article>
        );
      })}
    </main>
  );
}
