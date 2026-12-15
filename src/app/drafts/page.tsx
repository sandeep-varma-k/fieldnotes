import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { LANE_LABELS, type Lane } from "@/lib/lanes";
import { Nav } from "../nav";

export default async function DraftsPage() {
  const db = await createClient();
  const { data: drafts } = await db.from("drafts").select("*").neq("status", "discarded").order("created_at", { ascending: false }).limit(100);

  return (
    <main>
      <Nav />
      <h1>Drafts</h1>
      {!drafts?.length && <p>No drafts yet.</p>}
      {drafts?.map((d) => (
        <article key={d.id} style={{ borderBottom: "1px solid #ddd", padding: "0.75rem 0" }}>
          <small>
            {d.status} · {LANE_LABELS[d.lane as Lane]} · v{d.current_version}
            {d.hot_take ? " · hot take" : ""}
          </small>
          <p>
            <Link href={`/drafts/${d.id}`}>{d.body.slice(0, 140)}{d.body.length > 140 ? "…" : ""}</Link>
          </p>
        </article>
      ))}
    </main>
  );
}
