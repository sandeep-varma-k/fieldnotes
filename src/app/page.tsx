import { createClient } from "@/lib/supabase/server";
import { Nav } from "./nav";

const TABLES = [
  "entries", "aliases", "drafts", "draft_versions", "draft_entries",
  "sources", "digest_items", "queue_slots", "settings", "topic_suggestions",
] as const;

export default async function Home({ searchParams }: { searchParams: Promise<{ linkedin?: string }> }) {
  const { linkedin } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Phase 1 check: every table is reachable under RLS for the signed-in owner.
  const checks = await Promise.all(
    TABLES.map(async (t) => {
      const { count, error } = await supabase.from(t).select("*", { count: "exact", head: true });
      return { table: t, ok: !error, count: count ?? 0 };
    }),
  );

  const { data: st } = await supabase.from("settings").select("linkedin_member_id, linkedin_token_expires_at").maybeSingle();
  const connected = !!st?.linkedin_member_id;
  const expires = st?.linkedin_token_expires_at ? new Date(st.linkedin_token_expires_at) : null;
  const expired = !!expires && expires.getTime() < Date.now();

  return (
    <main>
      <Nav />
      <h1>Fieldnotes</h1>
      <p>Signed in as {user?.email}</p>
      <h2>LinkedIn</h2>
      {linkedin === "connected" && <p role="status">LinkedIn connected.</p>}
      {linkedin === "error" && <p role="alert">LinkedIn connection failed. Try again.</p>}
      <p>
        {connected && !expired ? `Connected${expires ? `, token expires ${expires.toLocaleDateString()}` : ""}.` : expired ? "Token expired." : "Not connected."}{" "}
        <a href="/api/linkedin/connect">{connected ? "Reconnect" : "Connect LinkedIn"}</a>
      </p>
      <h2>Tables</h2>
      <ul>
        {checks.map((c) => (
          <li key={c.table}>{c.table}: {c.ok ? `ok (${c.count} rows)` : "missing or blocked"}</li>
        ))}
      </ul>
      <form action="/auth/signout" method="post"><button type="submit">Sign out</button></form>
    </main>
  );
}
