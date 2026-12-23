import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { LANE_LABELS, type Lane } from "@/lib/lanes";
import { tooLongMessage } from "@/lib/linkedin";
import { ApproveToggle } from "./approve-toggle";
import { HotTakeToggle } from "./hot-take-toggle";
import { ScheduledList } from "./scheduled-list";
import { discard, reschedule, swap, toggleApproval, toggleHotTake } from "./actions";

type Slot = { id: string; scheduled_at: string; publish_status: string; error: string | null; published_at: string | null };
type Row = { id: string; body: string; lane: Lane; status: string; hot_take: boolean; current_version: number; output: string; queue_slots: Slot[] };

export default async function DraftsPage() {
  const db = await createClient();
  const [{ data }, { data: s }] = await Promise.all([
    db.from("drafts").select("*, queue_slots(id, scheduled_at, publish_status, error, published_at)").neq("status", "discarded").order("created_at", { ascending: false }).limit(200),
    db.from("settings").select("timezone").single(),
  ]);
  const tz = s?.timezone ?? "America/New_York";
  const when = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const rows = (data ?? []) as Row[];
  const tooLong = (d: Row) => (d.output === "linkedin" ? tooLongMessage(d.body) : null);
  const slotOf = (d: Row, st: string) => d.queue_slots.find((q) => q.publish_status === st);

  const review = rows.filter((d) => d.status === "needs_review");
  const failed = rows.filter((d) => d.status === "scheduled" && slotOf(d, "failed") && !slotOf(d, "pending") && !slotOf(d, "publishing"));
  const scheduled = rows.filter((d) => d.status === "scheduled" && !failed.includes(d)).sort((a, b) => (slotOf(a, "pending")?.scheduled_at ?? "").localeCompare(slotOf(b, "pending")?.scheduled_at ?? ""));
  const published = rows.filter((d) => d.status === "published").slice(0, 20);

  const Preview = ({ d }: { d: Row }) => (
    <Link href={`/drafts/${d.id}`}>{d.body.slice(0, 140)}{d.body.length > 140 ? "…" : ""}</Link>
  );
  const Meta = ({ d, status, extra }: { d: Row; status: string; extra?: string }) => (
    <div className="card__meta">
      <span className={`badge badge--${status}`}>{status}</span>
      <span className="badge badge--lane">{LANE_LABELS[d.lane]}</span>
      <span>v{d.current_version}</span>
      {d.hot_take && <span className="badge badge--hot">hot take</span>}
      {extra && <span>{extra}</span>}
    </div>
  );

  return (
    <main className="page">
      <h1>Drafts</h1>

      <h2>Needs review ({review.length})</h2>
      {!review.length && <p className="msg msg--info">Nothing waiting.</p>}
      {review.map((d) => (
        <article key={d.id} className="card">
          <Meta d={d} status="needs_review" /><p className="card__body"><Preview d={d} /></p>
          {tooLong(d) && <p className="msg msg--error">{tooLong(d)}</p>}
          <div className="row">
            <ApproveToggle id={d.id} checked={false} action={toggleApproval} disabled={!!tooLong(d)} />
            <HotTakeToggle id={d.id} checked={d.hot_take} action={toggleHotTake} />
            <form action={discard}><input type="hidden" name="id" value={d.id} /><button type="submit" className="btn--danger">Discard</button></form>
          </div>
        </article>
      ))}

      {failed.length > 0 && <h2>Failed ({failed.length})</h2>}
      {failed.map((d) => (
        <article key={d.id} className="card card--failed">
          <Meta d={d} status="failed" /><p className="card__body"><Preview d={d} /></p>
          <p role="alert" className="msg msg--error">{slotOf(d, "failed")?.error}</p>
          <div className="row">
            <form action={reschedule}><input type="hidden" name="id" value={d.id} /><button type="submit">Reschedule</button></form>
            <ApproveToggle id={d.id} checked action={toggleApproval} />
          </div>
        </article>
      ))}

      <h2>Scheduled ({scheduled.length})</h2>
      {!scheduled.length && <p className="msg msg--info">Nothing scheduled.</p>}
      <ScheduledList
        toggleApproval={toggleApproval}
        toggleHotTake={toggleHotTake}
        swap={swap}
        items={scheduled.map((d) => {
          const q = slotOf(d, "pending") ?? slotOf(d, "publishing");
          return {
            draftId: d.id,
            slotId: q?.id ?? null,
            preview: d.body.slice(0, 140) + (d.body.length > 140 ? "…" : ""),
            meta: `${LANE_LABELS[d.lane]} · v${d.current_version}`,
            when: q ? when(q.scheduled_at) : "no slot",
            hotTake: d.hot_take,
            locked: !!slotOf(d, "publishing"),
          };
        })}
      />

      <h2>Published</h2>
      {!published.length && <p className="msg msg--info">Nothing published yet.</p>}
      {published.map((d) => (
        <article key={d.id} className="card">
          <Meta d={d} status="published" extra={slotOf(d, "published")?.published_at ? when(slotOf(d, "published")!.published_at!) : undefined} />
          <p className="card__body"><Preview d={d} /></p>
        </article>
      ))}
    </main>
  );
}
