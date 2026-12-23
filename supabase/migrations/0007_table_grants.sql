-- Table privileges for the API roles. Earlier migrations relied on Supabase granting these
-- automatically, which does not happen on every project; without them every query fails with
-- "permission denied". Row level security still limits signed-in users to their own rows.
grant select, insert, update, delete on table
  public.entries, public.aliases, public.sources, public.digest_items, public.drafts,
  public.draft_versions, public.draft_entries, public.queue_slots, public.settings,
  public.topic_suggestions
to authenticated, service_role;

-- invites has no policies on purpose: only the server (service role) may touch it.
grant select, insert, update, delete on table public.invites to service_role;
