export type Shortcut = { id: string; label: string; hint: string; trigger: string; message: string };

const END = "Never approve, schedule or publish anything; I do that in the Fieldnotes app. Use aliases only (never real names) in anything you save.";

// Each message names the saved skill's trigger phrase AND spells out the instructions,
// so it still works if the skill does not fire.
export const SHORTCUTS: Shortcut[] = [
  {
    id: "log",
    label: "Log an event",
    hint: "Capture an experience or idea",
    trigger: "Fieldnotes: log an event",
    message: `Fieldnotes: log an event.\n\nUsing the Fieldnotes connector: I am going to tell you an experience or idea. Call resolve_alias for every person, company, team or project I mention, then save it with save_entry (pick the lane, tags, and a suggested use: linkedin, blog or keep). Don't ask follow-up questions unless I ask to go deeper, and don't turn it into a post. ${END}\n\nReady: what happened?`,
  },
  {
    id: "feed",
    label: "Get the feed",
    hint: "This week's digest",
    trigger: "Fieldnotes: get the feed",
    message: `Fieldnotes: get the feed.\n\nUsing the Fieldnotes connector: call get_digest with no lane, then give me a short rundown of this week's items grouped by lane, with each score and a one-line takeaway. Flag anything breaking. Then ask if I want to talk one through. ${END}`,
  },
  {
    id: "lined-up",
    label: "What do you have for me",
    hint: "Suggested topics and a draft",
    trigger: "Let's do a LinkedIn session",
    message: `Let's do a LinkedIn session.\n\nUsing the Fieldnotes connector: call get_session_brief. Tell me the queue length against the threshold, then suggest one or two topics from suggested_topics (or from the lowest-usage entries and the digest if there are none). When I pick one or bring my own, ask real follow-up questions, one at a time: what happened, what was decided, what resulted. Then write the finished draft in the Fieldnotes voice (a story from my experience, one lasting lesson, short, one call to action) and save it with save_draft, listing the entries used with weights. Call mark_suggestion with used for the suggestion I picked. No readback before drafting. ${END}`,
  },
  {
    id: "revise",
    label: "Revise a draft",
    hint: "Change a draft after reviewing",
    trigger: "Fieldnotes: revise a draft",
    message: `Fieldnotes: revise a draft.\n\nUsing the Fieldnotes connector: ask which draft I mean, then find it with get_draft (by id or a phrase from it) and show me where it stands. I will say what to change. Save the revision with update_draft, keeping the voice rules, and tell me plainly if it dropped back to needs review so I know to approve it again. ${END}`,
  },
  {
    id: "heard",
    label: "I heard something",
    hint: "Bring an outside topic or link",
    trigger: "Fieldnotes: I heard something",
    message: `Fieldnotes: I heard something.\n\nUsing the Fieldnotes connector: I will bring a topic I heard about or a link that is not my own experience. Look it up if needed, then save it with save_topic (title, url if any, notes, lane). Discuss my angle and ask what my experience says about it, one question at a time. Pull supporting entries with search_entries. Then write the draft about the durable principle behind the news, not the headline, and save it with save_draft, setting digest_item_id to the saved topic and listing the entries used with weights. ${END}`,
  },
];

export function claudeLinks(message: string) {
  const q = encodeURIComponent(message);
  return { deep: `claude://claude.ai/new?q=${q}`, web: `https://claude.ai/new?q=${q}` };
}
