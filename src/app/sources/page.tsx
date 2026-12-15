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
    <main className="page">
      <Nav />
      <h1>Sources</h1>
      <p className="muted"><small>The daily job skips sources with no feed URL. Paste each feed URL and confirm it works.</small></p>
      {!sources?.length && <form action={seed}><button type="submit" className="btn--primary">Add the starter sources</button></form>}
      {sources?.map((s) => (
        <form key={s.id} action={update} className="card card--source">
          <input type="hidden" name="id" value={s.id} />
          <div>
            <div className="card__title">{s.name}</div>
            <span className="badge badge--lane">{LANE_LABELS[s.lane as Lane]}</span>
          </div>
          <input name="url" defaultValue={s.url ?? ""} placeholder="Feed URL" aria-label={`Feed URL for ${s.name}`} />
          <label className="check"><input type="checkbox" name="active" defaultChecked={s.active} /> Active</label>
          <div className="row">
            <button type="submit" className="btn--primary">Save</button>
            <button formAction={remove} type="submit" className="btn--danger">Delete</button>
          </div>
        </form>
      ))}
      <h2>Add a source</h2>
      <form action={add} className="card form-stack">
        <input name="name" placeholder="Name" aria-label="Name" required />
        <input name="url" placeholder="Feed URL" aria-label="Feed URL" />
        <select name="lane" aria-label="Lane">{LANES.map((l) => <option key={l} value={l}>{LANE_LABELS[l]}</option>)}</select>
        <button type="submit" className="btn--primary">Add</button>
      </form>
    </main>
  );
}
