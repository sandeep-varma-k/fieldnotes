import type { SupabaseClient } from "@supabase/supabase-js";
import { assignSlot, type PostingConfig } from "./schedule";
import { tooLongMessage } from "./linkedin";

type Db = SupabaseClient;

async function planSlot(db: Db, userId: string, hotTake: boolean, excludeSlotId?: string): Promise<Date> {
  const [{ data: s, error: se }, { data: slots, error: le }] = await Promise.all([
    db.from("settings").select("posting_windows, timezone").eq("user_id", userId).single(),
    (() => {
      const q = db.from("queue_slots").select("scheduled_at").eq("user_id", userId).in("publish_status", ["pending", "publishing"]);
      return excludeSlotId ? q.neq("id", excludeSlotId) : q;
    })(),
  ]);
  if (se) throw new Error(`settings: ${se.message}`);
  if (le) throw new Error(`queue: ${le.message}`);
  return assignSlot({ now: new Date(), existing: (slots ?? []).map((r) => new Date(r.scheduled_at)), config: s!.posting_windows as PostingConfig, timezone: s!.timezone, hotTake });
}

/** Tick the checkbox: needs_review -> scheduled, with the next open slot. */
export async function approveDraft(db: Db, userId: string, draftId: string): Promise<Date> {
  const { data: draft } = await db.from("drafts").select("id, status, hot_take, output, body").eq("id", draftId).eq("user_id", userId).maybeSingle();
  if (!draft) throw new Error("Draft not found");
  if (draft.status !== "needs_review") throw new Error(`Only drafts in needs_review can be approved (this one is ${draft.status})`);
  if (draft.output !== "linkedin") throw new Error("Only LinkedIn drafts can be scheduled in version one");
  const tooLong = tooLongMessage(draft.body);
  if (tooLong) throw new Error(tooLong);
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
  const { data: draft } = await db.from("drafts").select("status, digest_item_id").eq("id", draftId).eq("user_id", userId).maybeSingle();
  if (!draft) throw new Error("Draft not found");
  if (draft.status === "published") throw new Error("A published draft cannot be discarded");
  await assertNotPublishing(db, draftId);
  await db.from("queue_slots").delete().eq("draft_id", draftId).in("publish_status", ["pending", "failed"]);
  await db.from("drafts").update({ status: "discarded" }).eq("id", draftId);
  if (draft.digest_item_id) await releaseTopic(db, userId, draft.digest_item_id);
}

/** A topic whose drafts were all discarded goes back into the digest. */
async function releaseTopic(db: Db, userId: string, digestItemId: string) {
  const { data, error } = await db.from("drafts").select("id").eq("user_id", userId).eq("digest_item_id", digestItemId).neq("status", "discarded").limit(1);
  if (error || data?.length) return;
  await db.from("digest_items").update({ state: "new" }).eq("id", digestItemId).eq("user_id", userId).eq("state", "used");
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

/** Swap the times of two pending slots (drag a post onto another slot, or move up or down). */
export async function swapSlots(db: Db, userId: string, a: string, b: string) {
  if (a === b) throw new Error("Pick two different slots");
  const { data } = await db.from("queue_slots").select("id, scheduled_at, publish_status").eq("user_id", userId).in("id", [a, b]);
  const sa = data?.find((x) => x.id === a), sb = data?.find((x) => x.id === b);
  if (!sa || !sb) throw new Error("Slot not found");
  if (sa.publish_status !== "pending" || sb.publish_status !== "pending") throw new Error("Only waiting slots can be moved");
  const one = await db.from("queue_slots").update({ scheduled_at: sb.scheduled_at }).eq("id", a).eq("publish_status", "pending").select("id");
  const two = await db.from("queue_slots").update({ scheduled_at: sa.scheduled_at }).eq("id", b).eq("publish_status", "pending").select("id");
  if (!one.data?.length || !two.data?.length) throw new Error("A slot changed while moving it; reload and try again");
}

/** Hot take: a flagged draft takes the next available slot instead of waiting its turn. */
export async function setHotTake(db: Db, userId: string, draftId: string, value: boolean) {
  const { data: draft } = await db.from("drafts").select("status").eq("id", draftId).eq("user_id", userId).maybeSingle();
  if (!draft) throw new Error("Draft not found");
  if (draft.status === "published" || draft.status === "discarded") throw new Error(`A ${draft.status} draft cannot be changed`);
  await db.from("drafts").update({ hot_take: value }).eq("id", draftId);
  if (!value || draft.status !== "scheduled") return;
  const { data: slot } = await db.from("queue_slots").select("id, scheduled_at").eq("draft_id", draftId).eq("publish_status", "pending").maybeSingle();
  if (!slot) return;
  const when = await planSlot(db, userId, true, slot.id);
  if (when.getTime() < new Date(slot.scheduled_at).getTime()) {
    await db.from("queue_slots").update({ scheduled_at: when.toISOString() }).eq("id", slot.id).eq("publish_status", "pending");
  }
}
