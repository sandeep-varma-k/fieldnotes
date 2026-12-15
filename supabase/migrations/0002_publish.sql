-- Publishing: a slot is claimed ('publishing') before posting so overlapping cron runs cannot double-post.
alter table public.queue_slots drop constraint queue_slots_publish_status_check;
alter table public.queue_slots add constraint queue_slots_publish_status_check
  check (publish_status in ('pending','publishing','published','failed'));
alter table public.queue_slots add column attempts int not null default 0;
