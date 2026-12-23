# Fieldnotes feature map

As of 2026-12-23. Sections 1 to 3 describe commit `583dde6`; the Status column notes later fixes. Update it as things change.

**How to read this:** "Code" means read in this repository. It does not mean tested against the live services. "Vendor claim" means taken from a vendor or comparison blog and not checked. "Theory" means a likely explanation that has not been tested.

## 1. What exists

| Area | Feature | Where | Status | Limits |
| --- | --- | --- | --- | --- |
| Capture | Save experience or idea (lane, tags, suggested use) | Connector `save_entry` | Built | No web form, edit or archive |
| Capture | Save outside topic or link | Connector `save_topic` | Built | Connector only |
| Privacy | Stable aliases, save rejected if a known real name remains | `resolve_alias`, `src/lib/aliases.ts` | Built | Only catches names already mapped. Tags and URLs are not checked |
| Bank | Entry list with draft and published usage | `/entries` | Built | Latest 100, no search or filter on the page |
| Bank | Search entries | `search_entries` | Built | Plain substring match, 100 rows |
| Writing | Save, fetch and revise drafts with versions | `save_draft`, `get_draft`, `update_draft` | Built | No tool to list drafts, no editing in the web app |
| Writing | Voice rules and session flows | `docs/claude-skill/SKILL.md` | Built | Firing on voice calls is unverified (README) |
| Writing | Blog output | `drafts.output` | Partial | Can be saved, cannot be scheduled or exported |
| Review | Approve, hot take, discard, version history | `/drafts` | Built | |
| Scheduling | Automatic slots, gaps, holidays, swap, move | `src/lib/schedule.ts` | Built | No calendar view |
| Publishing | LinkedIn text posts, one safe retry, failure email | `/api/cron/publish` | Built | Text only. Never tested live, as far as the README says |
| Feed | RSS/Atom fetch, AI lane tag and score | `/api/cron/feed` | Built | Starter sources have no URLs filled in |
| Feed | Weekly digest, dismiss | `/digest`, `get_digest` | Built | |
| Ideas | Nightly pairing of notes with news | `/api/cron/suggest` | Built | Not shown in the web app (connector and email only) |
| Alerts | Low-queue nudge, token expiry warning | `nudge`, `token-check` | Built | Needs Resend keys |
| Access | Password, email link, invite-only sign-up | `/login`, `/invites` | Built | No password reset or change. Invitees: see bug B4 |
| Settings | Lane weights, time zone, cadence, windows, weight cap | `/settings` | Built | |
| App | Home screen install, Claude shortcut buttons | `/`, `manifest.ts` | Built | iPhone prefill is unverified (README) |
| Quality | Type check | `npm run typecheck` | Passes | No tests or CI in the repository |
| Quality | Dependency audit | `npm audit --omit=dev` | 0 reported | |

## 2. Live state (checked 2026-12-23)

| Check | Result | Meaning |
| --- | --- | --- |
| Vercel projects in the one visible team | No Fieldnotes project | Theory: not deployed yet, or hosted elsewhere |
| Supabase database | Was hibernated; woke after a read request | It may hibernate again when idle (theory) |
| Migrations | 0001 to 0007 applied | |
| Data | 1 account, 0 entries, 0 drafts | |

## 3. Bugs and gaps found while mapping (from code, not reproduced)

| ID | Issue | Effect | Size | Status |
| --- | --- | --- | --- | --- |
| B1 | Nothing marks a digest item `used` | A topic you already wrote about keeps coming back in the digest and suggestions | S | Fixed 2026-12-23, not yet run live |
| B2 | Post length (3,000) is checked only at publish time | An over-long draft can be approved, then fails on its slot | S | Fixed 2026-12-23, not yet run live |
| B3 | Feed dedupe looks back 30 days, but URLs are unique forever | An undated feed item seen again after 30 days makes the whole day's insert fail | S | Fixed 2026-12-23, not yet run live |
| B4 | Connector and feed, suggest, nudge jobs serve only the owner, and the web app cannot create entries or drafts | Invited users have no way to add content | M to L | Open |
| B5 | `/invites` renders the navigation twice (page and layout) | Duplicate nav on that page | S | Fixed 2026-12-23, not yet run live |
| B6 | `#` is escaped before posting (`escapeCommentary`) | Theory: hashtags publish as plain text, not links. Test with a real post | S | Open |
| B7 | No table permissions for signed-in users or the server on the live database | Pages, connector and jobs could not read or write any table | S | Migration 0007 applied live 2026-12-23, access not yet verified |

## 4. What is easy to add

Sizes: S is one or two files with no schema change. M is a new screen or tool, possibly a migration. L is a new subsystem.

| Priority | Addition | Why | Size | Status |
| --- | --- | --- | --- | --- |
| 1 | Deploy and make one real test post | Everything below depends on a working live app | S to M (needs your accounts) | Open |
| 2 | Fix B1, B2, B3, B5 | Small and avoids visible failures | S | Fixed 2026-12-23, not yet run live |
| 3 | `list_drafts` connector tool | "What is waiting for review?" currently has no answer by voice | S | Open |
| 4 | Show suggested topics on Home or Digest | Data already exists | S | Open |
| 5 | Replace the Home "Tables" check with queue count, drafts to review, days left on the token | More useful first screen | S | Open |
| 6 | Character count and "View on LinkedIn" link on drafts | The post id is already stored | S | Open |
| 7 | Edit a draft and add an entry in the web app (reuse the alias check) | Works without opening Claude | M | Open |
| 8 | Entry search, filter, edit, archive | The bank gets hard to use as it grows | M | Open |
| 9 | Export all data (JSON or Markdown) | No backup path in the app today | S to M | Open |
| 10 | Story-bank tool: entries as interview (STAR) or self-review summaries | Same data, second use | S to M | Open |
| 11 | Type in post results by hand, feed them into suggestions | Learns what works without gated APIs | M | Open |
| 12 | Tests for scheduler, alias check, digest split | Pure functions, cheap to cover | S to M | Open |

**Hold for now**

| Addition | Reason |
| --- | --- |
| Automatic post analytics | Needs `r_member_postAnalytics` through LinkedIn's reviewed Community Management API (vendor claim). Individual eligibility unconfirmed |
| Image and document (carousel) posts | The Posts API supports them (vendor claim). Needs an upload flow and storage |
| Comment or engagement automation | Comparison blogs report account risk (vendor claim) |
| Other networks | A hosted or self-hosted scheduler already covers this |

## 5. What else is out there

All rows are vendor claims. Check prices and features before relying on them.

| Tool | What it is | Has that Fieldnotes lacks | Price mentioned |
| --- | --- | --- | --- |
| [Taplio](https://taplio.com/blog/taplio-alternatives) | All-in-one LinkedIn tool | Viral post library, analytics, engagement and lead features | $39 to $69 a month |
| [Supergrow](https://ertiqah.com/blog/supergrow-alternatives-2026) | AI writing and scheduling | Voice matching, carousels, auto first comment | From about $19 a month |
| [AuthoredUp](https://minerva33.com/en/blog/best-ai-linkedin-tools-2026) | Editor and analytics for posts you write | Formatting, preview, analytics | $19.95 a month |
| [Kleo](https://postsignal.co/blog/best-linkedin-content-tools-2026.html) | Guided writing and coaching | Templates, community | $99 a month |
| [Typefully](https://postfa.st/blog/social-media-schedulers-with-api-or-mcp-server) | Hosted drafts and queue with an MCP server | Several networks, media upload | Not checked |
| [Postiz](https://github.com/gitroomhq/postiz-app) | Open source (AGPL-3.0) scheduler with MCP, CLI and API | Many networks, self-hosting | Free to self-host |
| [BragBook](https://bragbook.io/best-brag-document-apps) | Work-wins journal | Pulls from GitHub, Jira, Linear; self-review and STAR output | Not checked |

**Where Fieldnotes differs:** none of the sources described the same combination of a private experience bank, aliasing enforced on save, per-entry reuse tracking and owner-only approval. This is from a short search, not a full market review.

**LinkedIn token:** sources say access tokens last 60 days and programmatic refresh is limited to approved partners ([source](https://www.outstand.so/blog/linkedin-posts-api), vendor claim). LinkedIn's own documentation could not be opened from this environment.
