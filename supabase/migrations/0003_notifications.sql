-- Dedupe daily notifications: at most one nudge and one token warning per day.
alter table public.settings add column last_nudge_at timestamptz;
alter table public.settings add column last_token_warning_at timestamptz;
