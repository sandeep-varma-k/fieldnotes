"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { approveDraft, discardDraft, rescheduleFailed, unapproveDraft } from "@/lib/lifecycle";

async function ctx(fd: FormData) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) throw new Error("Not signed in");
  const id = String(fd.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid draft id");
  return { db, userId: user.id, id };
}
const refresh = (id: string) => { revalidatePath("/drafts"); revalidatePath(`/drafts/${id}`); };

/** The approval checkbox. `to` is the state the owner is moving it to. */
export async function toggleApproval(fd: FormData) {
  const { db, userId, id } = await ctx(fd);
  if (fd.get("to") === "approve") await approveDraft(db, userId, id);
  else await unapproveDraft(db, userId, id);
  refresh(id);
}
export async function discard(fd: FormData) {
  const { db, userId, id } = await ctx(fd);
  await discardDraft(db, userId, id);
  refresh(id);
}
export async function reschedule(fd: FormData) {
  const { db, userId, id } = await ctx(fd);
  await rescheduleFailed(db, userId, id);
  refresh(id);
}
