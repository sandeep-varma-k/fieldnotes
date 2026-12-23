import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LANE_LABELS, type Lane } from "@/lib/lanes";
import { tooLongMessage } from "@/lib/linkedin";
import { ApproveToggle } from "../approve-toggle";
import { HotTakeToggle } from "../hot-take-toggle";
import { discard, toggleApproval, toggleHotTake } from "../actions";

export default async function DraftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const { data: draft } = await db.from("drafts").select("*").eq("id", id).maybeSingle();
  if (!draft) notFound();

  const [{ data: versions }, { data: links }] = await Promise.all([
    db.from("draft_versions").select("version, body, created_at").eq("draft_id", id).order("version", { ascending: false }),
    db.from("draft_entries").select("weight, entries(id, raw_text, entry_date)").eq("draft_id", id),
  ]);

  const tooLong = draft.output === "linkedin" ? tooLongMessage(draft.body) : null;

  return (
    <main className="page">
      <h1>Draft</h1>
      <div className="card">
        <div className="card__meta">
          <span className={`badge badge--${draft.status}`}>{draft.status}</span>
          <span className="badge badge--lane">{LANE_LABELS[draft.lane as Lane]}</span>
          <span>v{draft.current_version}</span>
          {draft.hot_take && <span className="badge badge--hot">hot take</span>}
          {draft.source_url && <span>{draft.source_url}</span>}
        </div>
        <p className="pre card__body">{draft.body}</p>
      </div>

      {draft.status === "needs_review" && tooLong && <p className="msg msg--error">{tooLong}</p>}
      {draft.status === "needs_review" && (
        <div className="row">
          <ApproveToggle id={draft.id} checked={false} action={toggleApproval} disabled={!!tooLong} />
          <form action={discard}><input type="hidden" name="id" value={draft.id} /><button type="submit" className="btn--danger">Discard</button></form>
        </div>
      )}
      {draft.status === "scheduled" && <ApproveToggle id={draft.id} checked action={toggleApproval} />}
      {(draft.status === "needs_review" || draft.status === "scheduled") && <HotTakeToggle id={draft.id} checked={draft.hot_take} action={toggleHotTake} />}

      <h2>Entries used</h2>
      {!links?.length && <p className="msg msg--info">None linked.</p>}
      <ul className="entry-list">
        {links?.map((l, i) => {
          const e = (Array.isArray(l.entries) ? l.entries[0] : l.entries) as { raw_text: string; entry_date: string } | null;
          return <li key={i}>weight {Number(l.weight).toFixed(2)} · {e?.entry_date}: {e?.raw_text.slice(0, 120)}</li>;
        })}
      </ul>

      <h2>Versions</h2>
      {versions?.map((v) => (
        <details key={v.version}>
          <summary>v{v.version} · {new Date(v.created_at).toLocaleString()}</summary>
          <p className="pre">{v.body}</p>
        </details>
      ))}
    </main>
  );
}
