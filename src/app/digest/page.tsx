import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { weeklyDigest } from "@/lib/digest";
import { LANES, LANE_LABELS } from "@/lib/lanes";
import { Nav } from "../nav";

async function dismiss(fd: FormData) {
  "use server";
  const db = await createClient();
  await db.from("digest_items").update({ state: "dismissed" }).eq("id", String(fd.get("id")));
  revalidatePath("/digest");
}

export default async function DigestPage() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  const items = await weeklyDigest(db, user!.id);
  return (
    <main>
      <Nav />
      <h1>This week's digest</h1>
      <p><small>Up to nine items, split by lane weight and shifted toward breaking news (score 9 or higher).</small></p>
      {!items.length && <p>Nothing yet. Add feed URLs on the Sources page; the daily feed job fills this in.</p>}
      {LANES.map((l) => {
        const rows = items.filter((i) => i.lane === l);
        if (!rows.length) return null;
        return (
          <section key={l}>
            <h2>{LANE_LABELS[l]}</h2>
            {rows.map((i) => (
              <article key={i.id} style={{ padding: "0.4rem 0" }}>
                <strong>{i.url ? <a href={i.url} target="_blank" rel="noreferrer">{i.title}</a> : i.title}</strong>
                <small> · {i.relevance_score ?? "unscored"}{i.breaking ? " · breaking" : ""}{i.origin === "owner" ? " · yours" : ""}</small>
                {i.summary && <p style={{ margin: "0.25rem 0" }}>{i.summary.slice(0, 200)}</p>}
                <form action={dismiss}><input type="hidden" name="id" value={i.id} /><button type="submit">Dismiss</button></form>
              </article>
            ))}
          </section>
        );
      })}
    </main>
  );
}
