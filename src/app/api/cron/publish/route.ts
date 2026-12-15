import { NextResponse, type NextRequest } from "next/server";
import { rejectUnlessCron } from "@/lib/cron";
import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt } from "@/lib/crypto";
import { createTextPost, LinkedInError } from "@/lib/linkedin";
import { notifyOwner } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_PER_RUN = 5;
const RETRY_DELAY_MS = 15 * 60_000;
const STALE_MS = 30 * 60_000;

type Draft = { id: string; status: string; body: string; output: string };
type Slot = { id: string; user_id: string; draft_id: string; attempts: number; publish_status: string; drafts: Draft | Draft[] | null };

async function run() {
  const db = createAdminClient();
  const now = Date.now();

  // One query for everything due. Slots stuck in 'publishing' are included so they can be failed, never re-posted.
  const stale = new Date(now - STALE_MS).toISOString();
  const { data, error } = await db
    .from("queue_slots")
    .select("id, user_id, draft_id, attempts, publish_status, drafts(id, status, body, output)")
    .lte("scheduled_at", new Date(now).toISOString())
    .or(`publish_status.eq.pending,and(publish_status.eq.publishing,updated_at.lt.${stale})`)
    .order("scheduled_at")
    .limit(MAX_PER_RUN);
  if (error) throw new Error(error.message);
  const due = (data ?? []) as unknown as Slot[];
  if (due.length === 0) return { due: 0 };

  const results: { slot: string; outcome: string }[] = [];
  const settingsCache = new Map<string, { linkedin_token_encrypted: string | null; linkedin_token_expires_at: string | null; linkedin_member_id: string | null }>();

  const fail = async (slot: Slot, message: string) => {
    await db.from("queue_slots").update({ publish_status: "failed", error: message }).eq("id", slot.id);
    await notifyOwner("Fieldnotes: a LinkedIn post failed", `A scheduled post did not publish.\n\n${message}\n\nOpen Fieldnotes to reschedule or edit it.`);
    results.push({ slot: slot.id, outcome: "failed" });
  };

  for (const slot of due) {
    const draft = Array.isArray(slot.drafts) ? slot.drafts[0] : slot.drafts;

    if (slot.publish_status === "publishing") {
      await fail(slot, "A previous attempt stopped mid-publish, so the outcome is unknown. Check LinkedIn before rescheduling to avoid a duplicate.");
      continue;
    }
    // Re-check the draft is still approved; if not, the slot is an orphan.
    if (!draft || draft.status !== "scheduled" || draft.output !== "linkedin") {
      await db.from("queue_slots").delete().eq("id", slot.id);
      results.push({ slot: slot.id, outcome: "skipped (draft no longer approved)" });
      continue;
    }

    // Claim the slot so an overlapping run cannot post it too.
    const attempts = slot.attempts + 1;
    const { data: claimed } = await db.from("queue_slots").update({ publish_status: "publishing", attempts }).eq("id", slot.id).eq("publish_status", "pending").select("id");
    if (!claimed?.length) continue;

    try {
      let s = settingsCache.get(slot.user_id);
      if (!s) {
        const { data: row } = await db.from("settings").select("linkedin_token_encrypted, linkedin_token_expires_at, linkedin_member_id").eq("user_id", slot.user_id).single();
        s = row!;
        settingsCache.set(slot.user_id, s);
      }
      if (!s.linkedin_token_encrypted || !s.linkedin_member_id) throw new LinkedInError("LinkedIn is not connected. Connect it in the app, then reschedule.", null, false);
      if (s.linkedin_token_expires_at && new Date(s.linkedin_token_expires_at).getTime() <= now) throw new LinkedInError("The LinkedIn token has expired. Reconnect LinkedIn in the app, then reschedule.", null, false);

      const postId = await createTextPost(decrypt(s.linkedin_token_encrypted), s.linkedin_member_id, draft.body);
      await db.from("queue_slots").update({ publish_status: "published", published_at: new Date().toISOString(), linkedin_post_id: postId, error: null }).eq("id", slot.id);
      await db.from("drafts").update({ status: "published" }).eq("id", draft.id);
      results.push({ slot: slot.id, outcome: "published" });
    } catch (e) {
      const err = e instanceof LinkedInError ? e : new LinkedInError(e instanceof Error ? e.message : "Publish failed", null, false);
      if (err.retryable && attempts < 2) {
        // One automatic retry, only for responses that prove nothing was posted (429/5xx).
        await db.from("queue_slots").update({ publish_status: "pending", scheduled_at: new Date(Date.now() + RETRY_DELAY_MS).toISOString(), error: err.message }).eq("id", slot.id);
        results.push({ slot: slot.id, outcome: "retry scheduled" });
      } else {
        await fail(slot, err.message);
      }
    }
  }
  return { due: due.length, results };
}

export async function POST(req: NextRequest) {
  const rejected = rejectUnlessCron(req);
  if (rejected) return rejected;
  try {
    return NextResponse.json(await run());
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}
export const GET = POST;
