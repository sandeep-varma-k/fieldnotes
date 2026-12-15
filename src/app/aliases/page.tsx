import { createClient } from "@/lib/supabase/server";
import { Nav } from "../nav";

export default async function AliasesPage() {
  const db = await createClient();
  const { data } = await db.from("aliases").select("real_name, alias, type").order("type").order("alias");
  return (
    <main>
      <Nav />
      <h1>Alias map</h1>
      <p><small>Private. Real names live only here and never appear in entries, drafts or posts.</small></p>
      {!data?.length && <p>No aliases yet.</p>}
      <table>
        <tbody>
          {data?.map((a) => (
            <tr key={a.type + a.alias}>
              <td style={{ paddingRight: "1rem" }}>{a.type}</td>
              <td style={{ paddingRight: "1rem" }}>{a.alias}</td>
              <td>{a.real_name}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
