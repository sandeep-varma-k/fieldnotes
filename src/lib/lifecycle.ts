import type { SupabaseClient } from "@supabase/supabase-js";
import { assignSlot, type PostingConfig } from "./schedule";

type Db = SupabaseClient;

async function planSlot(db: Db, userId: string, hotTake: boolean): Promise<Date> {
  const [{ data: s, error: se }, { data: slots, error: le }] = await Promise.all([
    db.from("settings").select("posting_windows, timezone").eq("user_id", userId).single(),
    db.from("queue_slots").select("scheduled_at").eq("user_id", userId).in("publish_status", ["pending", "publishing"]),
  ]);
  if (se) throw new Error(`settings: ${se.message}`);
  if (le) throw new Error(`queue: ${le.message}`);
  return assignSlot({ now: new Date(), existing: (slots ?? []).map((r) => new Date(r.scheduled_at)), config: s!.posting_windows as PostingConfig, timezone: s!.timezone, hotTake });
}

/** Tick the checkbox: needs_review -> scheduled, with the next open slot. */
export async function approveDraft(db: Db, userId: string, draftId: string): Promise<Date> {
  const { data: draft } = await db.from("drafts").select("id, status, hot_take, output").eq("id", draftId).eq("user_id", userId).maybeSingle();
  if (!draft) throw new Error("Draft not found");
  if (draft.status !== "needs_review") throw new Error(`Only drafts in needs_review can be approved (this one is ${draft.status})`);
  if (draft.output !== "linkedin") throw new Error("Only LinkedIn drafts can be scheduled in version one");
  const when = await planSlot(db, userId, draft.hot_take);
  // Claim the draft first so a double click cannot create two slots.
  const { data: claimed } = await db.from("drafts").update({ status: "scheduled" }).eq("id", draftId).eq("status", "needs_review").select("id");
  if (!claimed?.length) throw new Error("Draft was already approved");
  const { error } = await db.from("queue_slots").insert({ user_id: userId, draft_id: draftId, scheduled_at: when.toISOString() });
  if (error) {
    await db.from("drafts").update({ status: "needs_review" }).eq("id", draftId);
    throw new Error(`Could not schedule: ${error.message}`);
  }
  return when;
}

async function assertNotPublishing(db: Db, draftId: string) {
  const { data } = await db.from("queue_slots").select("id").eq("draft_id", draftId).eq("publish_status", "publishing").limit(1);
  if (data?.length) throw new Error("This post is being published right now");
}

/** Untick before publish: pull it out of the queue and return it to needs_review. */
export async function unapproveDraft(db: Db, userId: string, draftId: string) {
  const { data: draft } = await db.from("drafts").select("status").eq("id", draftId).eq("user_id", userId).maybeSingle();
  if (!draft) throw new Error("Draft not found");
  if (draft.status !== "scheduled" && draft.status !== "approved") throw new Error(`A ${draft.status} draft is not in the queue`);
  await assertNotPublishing(db, draftId);
  const del = await db.from("queue_slots").delete().eq("draft_id", draftId).in("publish_status", ["pending", "failed"]);
  if (del.error) throw new Error(del.error.message);
  await db.from("drafts").update({ status: "needs_review" }).eq("id", draftId);
}

/** Discard: releases entry weights (discarded drafts count for nothing) and any slot. */
export async function discardDraft(db: Db, userId: string, draftId: string) {
  const { data: draft } = await db.from("drafts").select("status").eq("id", draftId).eq("user_id", userId).maybeSingle();
  if (!draft) throw new Error("Draft not found");
  if (draft.status === "published") throw new Error("A published draft cannot be discarded");
  await assertNotPublishing(db, draftId);
  await db.from("queue_slots").delete().eq("draft_id", draftId).in("publish_status", ["pending", "failed"]);
  await db.from("drafts").update({ status: "discarded" }).eq("id", draftId);
}

/** After a failed publish: drop the failed slot and assign a fresh one. */
export async function rescheduleFailed(db: Db, userId: string, draftId: string): Promise<Date> {
  const { data: draft } = await db.from("drafts").select("status, hot_take").eq("id", draftId).eq("user_id", userId).maybeSingle();
  if (!draft || draft.status !== "scheduled") throw new Error("Draft is not waiting on a failed slot");
  const { data: failed } = await db.from("queue_slots").select("id").eq("draft_id", draftId).eq("publish_status", "failed");
  if (!failed?.length) throw new Error("No failed slot to reschedule");
  const when = await planSlot(db, userId, draft.hot_take);
  await db.from("queue_slots").delete().eq("draft_id", draftId).eq("publish_status", "failed");
  const { error } = await db.from("queue_slots").insert({ user_id: userId, draft_id: draftId, scheduled_at: when.toISOString() });
  if (error) throw new Error(`Could not reschedule: ${error.message}`);
  return when;
}
