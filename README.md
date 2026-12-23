# Fieldnotes

Private journal and idea bank with LinkedIn as its first output. See the build spec for the full design.

## Status

Phase 1 (foundation), Phase 2 (bank, aliases, usage weights, MCP connector at `/api/mcp`, read-only entries/drafts/aliases pages), Phase 3 (sources, daily feed job with AI tagging, weekly digest), Phase 4 (review backlog, approval checkbox, slot scheduling, LinkedIn connect and publish cron), Phase 5 (nightly suggestions, email nudge, token check, settings screen, drag to reschedule, hot-take flag).

## Setup

1. Create a new Supabase project. In Auth settings, keep **Allow new users to sign up** and the **Email** provider on (sign-ups are still invite only: migration 0006 puts a trigger on `auth.users` that rejects any sign-up without a valid invite). Then in Auth > URL Configuration set the Site URL to your `APP_BASE_URL` and add `<APP_BASE_URL>/auth/confirm` (and `http://localhost:3050/auth/confirm` for local dev) to the Redirect URLs. Supabase's built-in mailer is heavily rate limited, so set up custom SMTP for real use.
2. Apply `supabase/migrations/0001_init.sql` (SQL editor or `supabase db push`). Apply the later migrations too, in order; `0007_table_grants.sql` is what gives the app permission to read and write the tables.
3. `cp .env.example .env.local` and fill in the Phase 1 values.
4. `npm install && npm run dev`, create your own account first at `/login?mode=signup` (the first account needs no invite and becomes the owner), then use the **Invites** page to invite anyone else. Sign in with a password, sign in with a password, or use **Email link** (a one-click magic link; open it in the same browser you requested it from). The home page lists each table with its row count as a check.

Missing required environment variables raise a clear error naming the variable. Secrets are never committed.

## Connecting Claude (Phase 2)

Set `MCP_SERVER_SECRET`, deploy, then add a custom connector in Claude pointing at `https://<APP_BASE_URL>/api/mcp?key=<MCP_SERVER_SECRET>` (a `Authorization: Bearer` header also works). The query-string key can show up in access logs, so use a long random value and rotate it if it leaks. The connector acts as the single owner (the first user with a settings row) and has no approve or publish actions.

## Digest and cron (Phase 3)

- Sign in, open **Sources**, add the starter sources, then paste and confirm each feed URL. The job skips sources with no URL.
- Set `CRON_SECRET` and `ANTHROPIC_API_KEY` (optional `ANTHROPIC_MODEL`, default `claude-haiku-5-5`).
- In cronjob.org, call `POST https://<APP_BASE_URL>/api/cron/feed` once a day with the header `x-cron-secret: <CRON_SECRET>` (or `Authorization: Bearer`). Any request without the secret gets 401.
- The job fetches up to 8 recent items per source, drops duplicates (by URL and by title), asks the AI step to tag lane and score 0-10, and stores at most 40 new items per run. If the AI step fails, items are stored unscored in their source's lane.
- The **Digest** page and the connector's `get_digest` / `get_session_brief` show up to nine items split by lane weight, shifted toward lanes with breaking news (score 9 or higher).

## Review and publish (Phase 4)

- Apply `supabase/migrations/0002_publish.sql` after `0001`.
- Set `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_REDIRECT_URI` (must match the app's registered redirect, `<APP_BASE_URL>/api/linkedin/callback`) and `TOKEN_ENCRYPTION_KEY` (`openssl rand -base64 32`). The LinkedIn app needs the Share on LinkedIn and Sign in with LinkedIn (OpenID Connect) products.
- On the home page, click **Connect LinkedIn**. The token is stored AES-256-GCM encrypted. Reconnect from the same button when it expires.
- On **Drafts**, ticking Approve assigns the next open slot (one to two posts a week, different weekdays week to week, a morning or lunch window at a random time, at least one empty day between posts, no weekends or US federal holidays, in the settings time zone). Unticking pulls it back. A hot-take draft skips the weekly cap and takes the earliest slot that respects the gap. Posting rules live in `settings.posting_windows` until the settings screen exists.
- In cronjob.org, call `POST /api/cron/publish` every 15 minutes with the `x-cron-secret` header. It does one query and exits when nothing is due.
- Failures are recorded on the slot and shown under **Failed** with a Reschedule button. Only 429 and 5xx responses are retried, once, after 15 minutes. Anything where a post may already exist is never retried. Owner emails go through Resend when `NOTIFY_EMAIL_PROVIDER_KEY` and `NOTIFY_TO_EMAIL` are set; otherwise failures are visible in the app only.
- `LINKEDIN_API_VERSION` (default `202611`) is sent as the `Linkedin-Version` header. This and the token lifetime are unverified: test with one real post and a throwaway draft first.

## Nudge and polish (Phase 5)

Apply `supabase/migrations/0003_notifications.sql`. In cronjob.org, create one job per route below. Each is `POST https://<APP_BASE_URL>/api/cron/<route>` with the header `x-cron-secret: <CRON_SECRET>`.

| Route | Frequency | Does |
| --- | --- | --- |
| `publish` | Every 15 minutes | Publishes due approved posts |
| `feed` | Daily | Fetches sources, tags and scores items |
| `suggest` | Daily, after `feed` | Pairs low-usage entries with this week's digest items; keeps up to five unused suggestions and replaces unused ones older than a week |
| `nudge` | Daily, morning | When scheduled posts are below the threshold, emails one or two suggested topics; at most one per local day |
| `token-check` | Daily | Emails when the LinkedIn token expires within 7 days (or already has); at most one per local day |

Email needs `NOTIFY_EMAIL_PROVIDER_KEY` (a Resend API key) and `NOTIFY_TO_EMAIL`; `NOTIFY_FROM_EMAIL` is optional. Without them, the nudge and warnings report `sent: false` and nothing is emailed.

**Settings** (`/settings`) edits lane weights, time zone, posts per week, days between posts, weekday and holiday rules, the two posting windows, the nudge threshold and the entry weight cap.

**Reschedule:** on **Drafts**, drag a scheduled post onto another to swap their times, or use Move up and Move down (works on touch). **Hot take:** the checkbox on a draft makes it take the next open slot; on an already scheduled draft it moves up if an earlier slot is open.

## Supabase MCP in cloud sessions

`.mcp.json` points Claude Code at the hosted Supabase MCP server for this project only (`project_ref` is not a secret). The access token is never committed: save a Supabase personal access token on the cloud environment as `SUPABASE_ACCESS_TOKEN` (or as a network secret for `mcp.supabase.com`), then start a new session. The server is not read-only, so it can apply migrations; add `&read_only=true` to the URL to prevent writes.

## Home screen shortcuts and the Claude skill

The home page has five buttons (Log an event, Get the feed, What do you have for me, Revise a draft, I heard something). Each opens a new Claude chat with the message prefilled; you still tap send, and it does not start voice mode. The message names the skill trigger phrase and also spells out the instructions, so it works if the skill does not fire. Messages live in `src/lib/shortcuts.ts`.

Each button is a `claude://claude.ai/new?q=` link. A small script falls back to `https://claude.ai/new?q=` if the app does not take focus within 1.5 seconds, and "Copy message" is always available as the last resort. **Whether the iPhone app prefills a chat from these links is unverified: test it on your phone first.** To put the app on the home screen, open the site in Safari, then Share, then Add to Home Screen.

`docs/claude-skill/SKILL.md` is the saved skill: trigger phrases, session flows, voice-call behavior, alias rules, and the writing voice. Zip the `claude-skill` folder and upload it in Claude's skills settings. Whether a saved skill fires on a voice call is unverified; the fallback is to paste the body of that file into a Claude project's instructions.


The MCP connector and cron jobs act as the first user created (the earliest settings row), so make the account you want to own the data first. Other accounts get their own isolated data through RLS but are not served by those routes. To close sign-ups again, turn off new signups in Supabase Auth.

**Invite only.** The owner creates an invite per email on the Invites page and sends the link personally. Links are single use, tied to that email and expire after 7 days. Apply `supabase/migrations/0006_invites.sql`. Do not create the owner account from the Supabase dashboard after other users exist: the trigger will reject it like any sign-up.
