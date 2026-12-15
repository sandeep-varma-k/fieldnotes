import { createClient } from "@/lib/supabase/server";
import { Nav } from "../nav";

export default async function AliasesPage() {
  const db = await createClient();
  const { data } = await db.from("aliases").select("real_name, alias, type").order("type").order("alias");
  return (
    <main className="page">
      <Nav />
      <h1>Alias map</h1>
      <p className="muted"><small>Private. Real names live only here and never appear in entries, drafts or posts.</small></p>
      {!data?.length && <p className="msg msg--info">No aliases yet.</p>}
      <div className="table-wrap"><table>
        <thead><tr><th scope="col">Type</th><th scope="col">Alias</th><th scope="col">Real name</th></tr></thead>
        <tbody>
          {data?.map((a) => (
            <tr key={a.type + a.alias}>
              <td>{a.type}</td>
              <td>{a.alias}</td>
              <td>{a.real_name}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </main>
  );
}
