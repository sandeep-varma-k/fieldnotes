import type { SupabaseClient } from "@supabase/supabase-js";
import { ALIAS_TYPES, LANES, LANE_LABELS, type AliasType, type Lane } from "@/lib/lanes";
import { assertNoLeaks, resolveAlias } from "@/lib/aliases";
import { usageFor, usageOf } from "@/lib/usage";
import { weeklyDigest } from "@/lib/digest";
import { lowUsageEntries } from "@/lib/entries";
import { MAX_POST_LENGTH, tooLongMessage } from "@/lib/linkedin";

export type Ctx = { db: SupabaseClient; userId: string };
type Args = Record<string, unknown>;

const LANE_HELP = LANES.map((l) => `${l} = ${LANE_LABELS[l]}`).join("; ");
const SAFETY =
  "Never call anything that approves, schedules or publishes a draft; only the owner does that in the web app. ";
const ALIAS_RULE =
  "Before saving any text that mentions a person, employer, team or project, call resolve_alias for each name and use the alias in the text. The server rejects text that still contains a known real name. ";
const LENGTH_RULE = `A LinkedIn post can be at most ${MAX_POST_LENGTH} characters; the server rejects longer ones. `;
const VOICE =
  "Voice: professional with light, self-aware humor, never at the expense of a person, team or employer. Build the post around a story or incident from the owner's experience: open with the moment, say what happened, give the one lasting lesson. Short by default. End with one call to action (a question inviting the reader's experience, or a pointer to the blog post). Use specifics from the bank (what was decided, what resulted). When a news item is the hook, write about the durable principle, not the headline. Generalize employers, exact dollar figures and product names; flag unusually identifiable incidents to the owner before saving. ";

// ---- argument helpers
function str(a: Args, k: string, required = true): string | undefined {
  const v = a[k];
  if (v === undefined || v === null || v === "") {
    if (required) throw new Error(`${k} is required`);
    return undefined;
  }
  if (typeof v !== "string") throw new Error(`${k} must be a string`);
  return v;
}
function lane(a: Args, required = true): Lane | undefined {
  const v = str(a, "lane", required);
  if (v !== undefined && !(LANES as readonly string[]).includes(v)) throw new Error(`lane must be one of: ${LANES.join(", ")}`);
  return v as Lane | undefined;
}
const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const ok = (e: { message: string } | null, what: string) => {
  if (e) throw new Error(`${what}: ${e.message}`);
};

const laneSchema = { type: "string", enum: [...LANES], description: LANE_HELP };

type Tool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (ctx: Ctx, args: Args) => Promise<unknown>;
};

async function settingsRow(ctx: Ctx) {
  const { data, error } = await ctx.db.from("settings").select("*").eq("user_id", ctx.userId).single();
  ok(error, "settings");
  return data as { nudge_threshold: number; weight_cap: number };
}

async function queueSummary(ctx: Ctx) {
  const s = await settingsRow(ctx);
  const { data, error } = await ctx.db
    .from("queue_slots")
    .select("id, draft_id, scheduled_at, publish_status, drafts(lane, body)")
    .eq("user_id", ctx.userId)
    .eq("publish_status", "pending")
    .order("scheduled_at");
  ok(error, "queue");
  return { scheduled_count: data?.length ?? 0, threshold: s.nudge_threshold, below_threshold: (data?.length ?? 0) < s.nudge_threshold, slots: data ?? [] };
}

async function digestItems(ctx: Ctx, laneFilter?: Lane, limit = 9) {
  const since = new Date(Date.now() - 7 * 86400_000).toISOString();
  let q = ctx.db
    .from("digest_items")
    .select("id, title, url, summary, lane, relevance_score, origin")
    .eq("user_id", ctx.userId)
    .eq("state", "new")
    .gte("fetched_at", since)
    .order("relevance_score", { ascending: false, nullsFirst: false })
    .limit(limit);
  if (laneFilter) q = q.eq("lane", laneFilter);
  const { data, error } = await q;
  ok(error, "digest");
  return data ?? [];
}

export const TOOLS: Tool[] = [
  {
    name: "get_session_brief",
    description:
      "Call this first when the owner starts a LinkedIn session. Returns queue length versus the threshold, this week's digest items, the least-used saved entries, and one or two suggested topics. " + SAFETY,
    inputSchema: { type: "object", properties: {} },
    run: async (ctx) => {
      const [queue, digest, entries, sugg] = await Promise.all([
        queueSummary(ctx),
        weeklyDigest(ctx.db, ctx.userId),
        lowUsageEntries(ctx.db, ctx.userId, 5),
        ctx.db.from("topic_suggestions").select("id, entry_ids, digest_item_id, lane, angle").eq("user_id", ctx.userId).eq("state", "new").order("created_at", { ascending: false }).limit(2),
      ]);
      ok(sugg.error, "suggestions");
      return {
        queue: { scheduled_count: queue.scheduled_count, threshold: queue.threshold, below_threshold: queue.below_threshold },
        digest,
        lowest_usage_entries: entries,
        suggested_topics: sugg.data ?? [],
        note: sugg.data?.length ? undefined : "No prepared suggestions yet; propose topics from lowest_usage_entries and the digest.",
      };
    },
  },
  {
    name: "get_digest",
    description: "Current digest items (this week's feed and owner-supplied topics) with lane and relevance score. With no lane, returns the weekly digest: up to nine items split by lane weight and shifted toward breaking news. With a lane, returns that lane's top items.",
    inputSchema: { type: "object", properties: { lane: laneSchema } },
    run: async (ctx, a) => {
      const l = lane(a, false);
      return { items: l ? await digestItems(ctx, l, 30) : await weeklyDigest(ctx.db, ctx.userId) };
    },
  },
  {
    name: "search_entries",
    description:
      "Search saved entries. Returns matches with draft_weight (claimed by drafts in review/approved/scheduled) and published_weight (used by published posts). max_usage keeps only entries whose draft and published weights are both at or below it.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        lane: laneSchema,
        tags: { type: "array", items: { type: "string" } },
        max_usage: { type: "number" },
      },
    },
    run: async (ctx, a) => {
      let q = ctx.db.from("entries").select("id, raw_text, lane, tags, suggested_use, entry_date").eq("user_id", ctx.userId).eq("status", "active").order("created_at", { ascending: false }).limit(100);
      const text = str(a, "query", false);
      if (text) q = q.ilike("raw_text", `%${text.replace(/[%_\\]/g, "\\$&")}%`);
      const l = lane(a, false);
      if (l) q = q.eq("lane", l);
      if (Array.isArray(a.tags) && a.tags.length) q = q.overlaps("tags", a.tags.map(String));
      const { data, error } = await q;
      ok(error, "search");
      const usage = await usageFor(ctx.db, ctx.userId, (data ?? []).map((e) => e.id));
      let rows = (data ?? []).map((e) => ({ ...e, ...usageOf(usage, e.id) }));
      if (typeof a.max_usage === "number") {
        const m = a.max_usage;
        rows = rows.filter((e) => e.draft_weight <= m && e.published_weight <= m);
      }
      return { entries: rows };
    },
  },
  {
    name: "save_entry",
    description:
      "Save an experience or idea to the bank, in the owner's words. No follow-up questions needed for a quick capture. " + ALIAS_RULE +
      "Do not turn the entry into a post unless the owner asks. suggested_use: linkedin, blog or keep.",
    inputSchema: {
      type: "object",
      required: ["raw_text", "lane"],
      properties: {
        raw_text: { type: "string" },
        lane: laneSchema,
        tags: { type: "array", items: { type: "string" } },
        suggested_use: { type: "string", enum: ["linkedin", "blog", "keep"] },
      },
    },
    run: async (ctx, a) => {
      const raw = str(a, "raw_text")!;
      await assertNoLeaks(ctx.db, ctx.userId, raw);
      const use = str(a, "suggested_use", false) ?? "keep";
      if (!["linkedin", "blog", "keep"].includes(use)) throw new Error("suggested_use must be linkedin, blog or keep");
      const { data, error } = await ctx.db
        .from("entries")
        .insert({ user_id: ctx.userId, raw_text: raw, lane: lane(a), tags: Array.isArray(a.tags) ? a.tags.map(String) : [], suggested_use: use })
        .select()
        .single();
      ok(error, "save_entry");
      return { entry: data };
    },
  },
  {
    name: "save_draft",
    description:
      "Save a finished LinkedIn draft with status needs_review. The owner reviews and approves it in the web app. " + SAFETY + ALIAS_RULE + LENGTH_RULE + VOICE +
      "entries_used lists the bank entries the post draws on, each with a weight from 0 to 1 for how much of the entry it uses. Set digest_item_id when the post came from a saved topic. hot_take publishes faster; only set it when the owner asks.",
    inputSchema: {
      type: "object",
      required: ["body", "lane"],
      properties: {
        body: { type: "string" },
        output: { type: "string", enum: ["linkedin", "blog"] },
        lane: laneSchema,
        hot_take: { type: "boolean" },
        source_url: { type: "string" },
        digest_item_id: { type: "string" },
        entries_used: {
          type: "array",
          items: { type: "object", required: ["entry_id", "weight"], properties: { entry_id: { type: "string" }, weight: { type: "number", minimum: 0, maximum: 1 } } },
        },
      },
    },
    run: async (ctx, a) => {
      const body = str(a, "body")!;
      await assertNoLeaks(ctx.db, ctx.userId, body);
      const output = str(a, "output", false) ?? "linkedin";
      if (!["linkedin", "blog"].includes(output)) throw new Error("output must be linkedin or blog");
      const tooLong = output === "linkedin" ? tooLongMessage(body) : null;
      if (tooLong) throw new Error(`Not saved: ${tooLong}`);
      const used = (Array.isArray(a.entries_used) ? a.entries_used : []) as { entry_id?: unknown; weight?: unknown }[];
      const links = used.map((u) => {
        const id = String(u.entry_id ?? "");
        const w = Number(u.weight);
        if (!isUuid(id)) throw new Error(`entries_used has an invalid entry_id: ${id}`);
        if (!(w >= 0 && w <= 1)) throw new Error("entries_used weights must be between 0 and 1");
        return { entry_id: id, weight: w };
      });
      if (links.length) {
        const { data, error } = await ctx.db.from("entries").select("id").eq("user_id", ctx.userId).in("id", links.map((l) => l.entry_id));
        ok(error, "entries lookup");
        if ((data?.length ?? 0) !== new Set(links.map((l) => l.entry_id)).size) throw new Error("entries_used references an entry that does not exist");
      }
      const digestId = str(a, "digest_item_id", false);
      if (digestId && !isUuid(digestId)) throw new Error("digest_item_id is invalid");

      const { data: draft, error } = await ctx.db
        .from("drafts")
        .insert({ user_id: ctx.userId, output, body, lane: lane(a), hot_take: a.hot_take === true, source_url: str(a, "source_url", false) ?? null, digest_item_id: digestId ?? null })
        .select()
        .single();
      ok(error, "save_draft");
      try {
        const v = await ctx.db.from("draft_versions").insert({ user_id: ctx.userId, draft_id: draft.id, version: 1, body });
        ok(v.error, "save version");
        if (links.length) {
          const l = await ctx.db.from("draft_entries").insert(links.map((x) => ({ user_id: ctx.userId, draft_id: draft.id, ...x })));
          ok(l.error, "link entries");
        }
        if (digestId) {
          // So the topic stops coming back in the digest and suggestions.
          const u = await ctx.db.from("digest_items").update({ state: "used" }).eq("id", digestId).eq("user_id", ctx.userId);
          ok(u.error, "mark topic used");
        }
      } catch (e) {
        await ctx.db.from("drafts").delete().eq("id", draft.id); // cascades; keeps the save all-or-nothing
        throw e;
      }
      return { draft };
    },
  },
  {
    name: "get_draft",
    description: "Fetch a draft with its current body and all versions. Give a draft id, or search text to find it in the body.",
    inputSchema: { type: "object", properties: { id: { type: "string" }, search: { type: "string" } } },
    run: async (ctx, a) => {
      const id = str(a, "id", false);
      const search = str(a, "search", false);
      if (!id && !search) throw new Error("Give id or search");
      let q = ctx.db.from("drafts").select("*").eq("user_id", ctx.userId);
      if (id) {
        if (!isUuid(id)) throw new Error("id is invalid");
        q = q.eq("id", id);
      } else q = q.ilike("body", `%${search!.replace(/[%_\\]/g, "\\$&")}%`).neq("status", "discarded");
      const { data, error } = await q.order("created_at", { ascending: false }).limit(5);
      ok(error, "get_draft");
      if (!data?.length) throw new Error("No matching draft");
      const draft = data[0];
      const [versions, entries] = await Promise.all([
        ctx.db.from("draft_versions").select("version, body, created_at").eq("draft_id", draft.id).order("version"),
        ctx.db.from("draft_entries").select("entry_id, weight").eq("draft_id", draft.id),
      ]);
      ok(versions.error, "versions");
      return { draft, versions: versions.data, entries_used: entries.data ?? [], other_matches: data.slice(1).map((d) => ({ id: d.id, status: d.status, preview: d.body.slice(0, 80) })) };
    },
  },
  {
    name: "update_draft",
    description:
      "Save a revised body as a new version of a draft. If the draft was approved or scheduled, it returns to needs_review and loses its slot, so tell the owner to re-approve. " + SAFETY + ALIAS_RULE + LENGTH_RULE + VOICE,
    inputSchema: { type: "object", required: ["id", "body"], properties: { id: { type: "string" }, body: { type: "string" } } },
    run: async (ctx, a) => {
      const id = str(a, "id")!;
      const body = str(a, "body")!;
      if (!isUuid(id)) throw new Error("id is invalid");
      await assertNoLeaks(ctx.db, ctx.userId, body);
      const { data: d, error } = await ctx.db.from("drafts").select("*").eq("id", id).eq("user_id", ctx.userId).single();
      ok(error, "draft lookup");
      if (d.status === "published" || d.status === "discarded") throw new Error(`A ${d.status} draft cannot be edited`);
      const tooLong = d.output === "linkedin" ? tooLongMessage(body) : null;
      if (tooLong) throw new Error(`Not saved: ${tooLong}`);
      const version = d.current_version + 1;
      const v = await ctx.db.from("draft_versions").insert({ user_id: ctx.userId, draft_id: id, version, body });
      ok(v.error, "save version");
      const reset = d.status === "approved" || d.status === "scheduled";
      const { data: updated, error: ue } = await ctx.db
        .from("drafts")
        .update({ body, current_version: version, ...(reset ? { status: "needs_review" } : {}) })
        .eq("id", id)
        .select()
        .single();
      ok(ue, "update_draft");
      if (reset) {
        const del = await ctx.db.from("queue_slots").delete().eq("draft_id", id).eq("publish_status", "pending");
        ok(del.error, "release slot");
      }
      return { draft: updated, reset_to_needs_review: reset };
    },
  },
  {
    name: "get_queue",
    description: "Scheduled slots waiting to publish, and the count against the nudge threshold.",
    inputSchema: { type: "object", properties: {} },
    run: (ctx) => queueSummary(ctx),
  },
  {
    name: "resolve_alias",
    description:
      "Get the alias for a real name, creating one if new. The same real name always returns the same alias. Call this for every person, company, team or project before saving text, and use only the alias in saved text. Never repeat the real name in anything you save.",
    inputSchema: { type: "object", required: ["real_name", "type"], properties: { real_name: { type: "string" }, type: { type: "string", enum: [...ALIAS_TYPES] } } },
    run: async (ctx, a) => {
      const type = str(a, "type")!;
      if (!(ALIAS_TYPES as readonly string[]).includes(type)) throw new Error(`type must be one of: ${ALIAS_TYPES.join(", ")}`);
      return resolveAlias(ctx.db, ctx.userId, str(a, "real_name")!, type as AliasType);
    },
  },
  {
    name: "save_topic",
    description:
      "Save an outside topic or link the owner heard about (the 'I heard something' flow) as a digest item with owner origin. It does not count toward any entry's usage. " + ALIAS_RULE,
    inputSchema: { type: "object", required: ["title", "lane"], properties: { title: { type: "string" }, url: { type: "string" }, notes: { type: "string" }, lane: laneSchema } },
    run: async (ctx, a) => {
      const title = str(a, "title")!;
      const notes = str(a, "notes", false);
      await assertNoLeaks(ctx.db, ctx.userId, `${title}\n${notes ?? ""}`);
      const url = str(a, "url", false) ?? null;
      if (url) {
        const { data } = await ctx.db.from("digest_items").select("*").eq("user_id", ctx.userId).eq("url", url).maybeSingle();
        if (data) return { digest_item: data, already_saved: true };
      }
      const { data, error } = await ctx.db
        .from("digest_items")
        .insert({ user_id: ctx.userId, origin: "owner", source_id: null, title, url, summary: notes ?? null, lane: lane(a) })
        .select()
        .single();
      ok(error, "save_topic");
      return { digest_item: data };
    },
  },
  {
    name: "mark_suggestion",
    description: "Mark a prepared topic suggestion as used (the owner picked it) or dismissed.",
    inputSchema: { type: "object", required: ["id", "state"], properties: { id: { type: "string" }, state: { type: "string", enum: ["used", "dismissed"] } } },
    run: async (ctx, a) => {
      const id = str(a, "id")!;
      const state = str(a, "state")!;
      if (!isUuid(id)) throw new Error("id is invalid");
      if (state !== "used" && state !== "dismissed") throw new Error("state must be used or dismissed");
      const { data, error } = await ctx.db.from("topic_suggestions").update({ state }).eq("id", id).eq("user_id", ctx.userId).select().single();
      ok(error, "mark_suggestion");
      return { suggestion: data };
    },
  },
];
