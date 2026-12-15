import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { LANES, LANE_LABELS, type Lane } from "@/lib/lanes";
import { STARTER_SOURCES } from "@/lib/starter-sources";
import { Nav } from "../nav";

function cleanUrl(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) throw new Error("Feed URL must start with http:// or https://");
  return s;
}

async function seed() {
  "use server";
  const db = await createClient();
  const { count } = await db.from("sources").select("*", { count: "exact", head: true });
  if (!count) await db.from("sources").insert(STARTER_SOURCES.map((s) => ({ ...s, url: null })));
  revalidatePath("/sources");
}
async function add(fd: FormData) {
  "use server";
  const lane = String(fd.get("lane"));
  if (!(LANES as readonly string[]).includes(lane)) return;
  const db = await createClient();
  await db.from("sources").insert({ name: String(fd.get("name") ?? "").trim() || "Untitled", url: cleanUrl(fd.get("url")), lane });
  revalidatePath("/sources");
}
async function update(fd: FormData) {
  "use server";
  const db = await createClient();
  await db.from("sources").update({ url: cleanUrl(fd.get("url")), active: fd.get("active") === "on" }).eq("id", String(fd.get("id")));
  revalidatePath("/sources");
}
async function remove(fd: FormData) {
  "use server";
  const db = await createClient();
  await db.from("sources").delete().eq("id", String(fd.get("id")));
  revalidatePath("/sources");
}

export default async function SourcesPage() {
  const db = await createClient();
  const { data: sources } = await db.from("sources").select("*").order("lane").order("name");
  return (
    <main>
      <Nav />
      <h1>Sources</h1>
      <p><small>The daily job skips sources with no feed URL. Paste each feed URL and confirm it works.</small></p>
      {!sources?.length && <form action={seed}><button type="submit">Add the starter sources</button></form>}
      {sources?.map((s) => (
        <form key={s.id} action={update} style={{ display: "flex", gap: "0.5rem", alignItems: "center", padding: "0.4rem 0", flexWrap: "wrap" }}>
          <input type="hidden" name="id" value={s.id} />
          <span style={{ minWidth: 220 }}>{s.name} <small>({LANE_LABELS[s.lane as Lane]})</small></span>
          <input name="url" defaultValue={s.url ?? ""} placeholder="Feed URL" style={{ flex: 1, minWidth: 200 }} />
          <label><input type="checkbox" name="active" defaultChecked={s.active} /> active</label>
          <button type="submit">Save</button>
          <button formAction={remove} type="submit">Delete</button>
        </form>
      ))}
      <h2>Add a source</h2>
      <form action={add} style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        <input name="name" placeholder="Name" required />
        <input name="url" placeholder="Feed URL" />
        <select name="lane">{LANES.map((l) => <option key={l} value={l}>{LANE_LABELS[l]}</option>)}</select>
        <button type="submit">Add</button>
      </form>
    </main>
  );
}
