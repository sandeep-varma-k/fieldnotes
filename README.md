# Fieldnotes

Private journal and idea bank with LinkedIn as its first output. See the build spec for the full design.

## Status

Phase 1 (foundation): Next.js app, Supabase schema with row-level security, owner login, `.env.example`.

## Setup

1. Create a new Supabase project. In Auth settings, **disable new signups**, then create the single owner user (Auth > Users).
2. Apply `supabase/migrations/0001_init.sql` (SQL editor or `supabase db push`).
3. `cp .env.example .env.local` and fill in the Phase 1 values.
4. `npm install && npm run dev`, then sign in at `/login`. The home page lists each table with its row count as a check.

Missing required environment variables raise a clear error naming the variable. Secrets are never committed.
