# Fieldnotes

Private journal and idea bank with LinkedIn as its first output. See the build spec for the full design.

## Status

Phase 1 (foundation), Phase 2 (bank, aliases, usage weights, MCP connector at `/api/mcp`, read-only entries/drafts/aliases pages), Phase 3 (sources, daily feed job with AI tagging, weekly digest).

## Setup

1. Create a new Supabase project. In Auth settings, **disable new signups**, then create the single owner user (Auth > Users).
2. Apply `supabase/migrations/0001_init.sql` (SQL editor or `supabase db push`).
3. `cp .env.example .env.local` and fill in the Phase 1 values.
4. `npm install && npm run dev`, then sign in at `/login`. The home page lists each table with its row count as a check.

Missing required environment variables raise a clear error naming the variable. Secrets are never committed.

## Connecting Claude (Phase 2)

Set `MCP_SERVER_SECRET`, deploy, then add a custom connector in Claude pointing at `https://<APP_BASE_URL>/api/mcp?key=<MCP_SERVER_SECRET>` (a `Authorization: Bearer` header also works). The query-string key can show up in access logs, so use a long random value and rotate it if it leaks. The connector acts as the single owner (the first user with a settings row) and has no approve or publish actions.

## Digest and cron (Phase 3)

- Sign in, open **Sources**, add the starter sources, then paste and confirm each feed URL. The job skips sources with no URL.
- Set `CRON_SECRET` and `ANTHROPIC_API_KEY` (optional `ANTHROPIC_MODEL`, default `claude-haiku-5-5`).
- In cronjob.org, call `POST https://<APP_BASE_URL>/api/cron/feed` once a day with the header `x-cron-secret: <CRON_SECRET>` (or `Authorization: Bearer`). Any request without the secret gets 401.
- The job fetches up to 8 recent items per source, drops duplicates (by URL and by title), asks the AI step to tag lane and score 0-10, and stores at most 40 new items per run. If the AI step fails, items are stored unscored in their source's lane.
- The **Digest** page and the connector's `get_digest` / `get_session_brief` show up to nine items split by lane weight, shifted toward lanes with breaking news (score 9 or higher).
