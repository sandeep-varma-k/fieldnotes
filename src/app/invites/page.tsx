import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { isOwner } from "@/lib/invites";
import { Nav } from "../nav";
import { createInvite, revokeInvite } from "./actions";

type Row = { id: string; email: string; created_at: string; expires_at: string; used_at: string | null; revoked_at: string | null };

function status(r: Row): string {
  if (r.used_at) return "Accepted";
  if (r.revoked_at) return "Revoked";
  return new Date(r.expires_at) < new Date() ? "Expired" : "Pending";
}

export default async function InvitesPage({ searchParams }: { searchParams: Promise<{ new?: string; to?: string; error?: string }> }) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user || !(await isOwner(user.id))) redirect("/");

  const { new: token, to, error } = await searchParams;
  const { data } = await createAdminClient()
    .from("invites")
    .select("id, email, created_at, expires_at, used_at, revoked_at")
    .order("created_at", { ascending: false });
  const rows = (data ?? []) as Row[];
  const link = token ? `${env.appBaseUrl.replace(/\/$/, "")}/login?mode=signup&invite=${encodeURIComponent(token)}` : null;

  return (
    <main className="page">
      <Nav />
      <h1>Invites</h1>
      <p className="muted"><small>Fieldnotes is invite only. Create an invite for someone you know, then send them the link yourself. Each link works once, for that email only, and expires after 7 days.</small></p>

      <form action={createInvite} className="form-stack">
        <input name="email" type="email" placeholder="Their email" aria-label="Email to invite" required />
        <button type="submit" className="btn--primary">Create invite link</button>
      </form>
      {error && <p role="alert" className="msg msg--error">{error === "email" ? "Enter a valid email." : "Could not save the invite."}</p>}

      {link && (
        <div role="status" className="msg msg--ok">
          <p>Invite for {to}. Copy this link now; it is shown only once.</p>
          <input readOnly value={link} aria-label="Invite link" />
        </div>
      )}

      {!rows.length && <p className="msg msg--info">No invites yet.</p>}
      {rows.length > 0 && (
        <div className="table-wrap"><table>
          <thead><tr><th scope="col">Email</th><th scope="col">Status</th><th scope="col">Expires</th><th scope="col">Action</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.email}</td>
                <td>{status(r)}</td>
                <td>{new Date(r.expires_at).toLocaleDateString("en-GB")}</td>
                <td>
                  {status(r) === "Pending" && (
                    <form action={revokeInvite}>
                      <input type="hidden" name="id" value={r.id} />
                      <button type="submit" className="btn--danger btn--sm">Revoke</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </main>
  );
}
