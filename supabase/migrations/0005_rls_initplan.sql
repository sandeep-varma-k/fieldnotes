-- Evaluate auth.uid() once per query rather than once per row.
do $$
declare t text;
begin
  foreach t in array array['entries','aliases','sources','digest_items','drafts','draft_versions',
                           'draft_entries','queue_slots','settings','topic_suggestions']
  loop
    execute format('drop policy %I on public.%I', t || '_owner', t);
    execute format($p$create policy %I on public.%I for all to authenticated
                      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))$p$,
                   t || '_owner', t);
  end loop;
end $$;
