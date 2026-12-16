import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { weeklyDigest } from "@/lib/digest";
import { LANES, LANE_LABELS } from "@/lib/lanes";

async function dismiss(fd: FormData) {
  "use server";
  const db = await createClient();
  await db.from("digest_items").update({ state: "dismissed" }).eq("id", String(fd.get("id")));
  revalidatePath("/digest");
}

export default async function DigestPage() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  let items: Awaited<ReturnType<typeof weeklyDigest>> = [];
  let failure: string | null = null;
  try {
    items = await weeklyDigest(db, user!.id);
  } catch (e) {
    console.error("digest page failed", e);
    failure = e instanceof Error ? e.message : "Unknown error";
  }
  return (
    <main className="page">
      <h1>This week's digest</h1>
      <p className="muted"><small>Up to nine items, split by lane weight and shifted toward breaking news (score 9 or higher).</small></p>
      {failure && <p role="alert" className="msg msg--error">Couldn't load the digest. {failure}</p>}
      {!failure && !items.length && <p className="msg msg--info">Nothing yet. Add feed URLs on the Sources page; the daily feed job fills this in.</p>}
      {LANES.map((l) => {
        const rows = items.filter((i) => i.lane === l);
        if (!rows.length) return null;
        return (
          <section key={l}>
            <h2>{LANE_LABELS[l]}</h2>
            {rows.map((i) => (
              <article key={i.id} className="card">
                <div className="card__meta">
                  <span>Score {i.relevance_score ?? "unscored"}</span>
                  {i.breaking && <span className="badge badge--hot">breaking</span>}
                  {i.origin === "owner" && <span className="badge">yours</span>}
                </div>
                <p className="card__title">{i.url ? <a href={i.url} target="_blank" rel="noreferrer">{i.title}</a> : i.title}</p>
                {i.summary && <p className="card__body">{i.summary.slice(0, 200)}</p>}
                <form action={dismiss}><input type="hidden" name="id" value={i.id} /><button type="submit" className="btn--sm">Dismiss</button></form>
              </article>
            ))}
          </section>
        );
      })}
    </main>
  );
}
