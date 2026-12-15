-- Fieldnotes schema. Every table: id, user_id, created_at, updated_at, RLS scoped to user_id.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------- entries
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  raw_text text not null,
  lane text not null check (lane in ('delivery','people','ai','data')),
  tags text[] not null default '{}',
  suggested_use text not null default 'keep' check (suggested_use in ('linkedin','blog','keep')),
  status text not null default 'active',
  entry_date date not null default current_date
);

-- ---------------------------------------------------------------- aliases
create table public.aliases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  real_name text not null,
  alias text not null,
  type text not null check (type in ('person','company','team','project','other')),
  unique (user_id, real_name, type),
  unique (user_id, alias)
);

-- ---------------------------------------------------------------- sources
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null,
  url text,
  lane text not null check (lane in ('delivery','people','ai','data')),
  active boolean not null default true
);

-- ---------------------------------------------------------------- digest_items
create table public.digest_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  source_id uuid references public.sources(id) on delete set null,
  origin text not null default 'feed' check (origin in ('feed','owner')),
  title text not null,
  url text,
  summary text,
  lane text not null check (lane in ('delivery','people','ai','data')),
  relevance_score numeric,
  fetched_at timestamptz not null default now(),
  state text not null default 'new' check (state in ('new','used','dismissed'))
);
create unique index digest_items_user_url_idx on public.digest_items (user_id, url) where url is not null;

-- ---------------------------------------------------------------- drafts
create table public.drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  output text not null default 'linkedin' check (output in ('linkedin','blog')),
  body text not null,
  lane text not null check (lane in ('delivery','people','ai','data')),
  status text not null default 'needs_review'
    check (status in ('needs_review','approved','scheduled','published','discarded')),
  hot_take boolean not null default false,
  source_url text,
  digest_item_id uuid references public.digest_items(id) on delete set null,
  current_version int not null default 1
);

create table public.draft_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  draft_id uuid not null references public.drafts(id) on delete cascade,
  version int not null,
  body text not null,
  unique (draft_id, version)
);

create table public.draft_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  draft_id uuid not null references public.drafts(id) on delete cascade,
  entry_id uuid not null references public.entries(id) on delete cascade,
  weight numeric not null check (weight >= 0 and weight <= 1),
  unique (draft_id, entry_id)
);

-- ---------------------------------------------------------------- queue_slots
create table public.queue_slots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  draft_id uuid not null references public.drafts(id) on delete cascade,
  scheduled_at timestamptz not null,
  publish_status text not null default 'pending' check (publish_status in ('pending','published','failed')),
  error text,
  published_at timestamptz,
  linkedin_post_id text
);
create index queue_slots_due_idx on public.queue_slots (scheduled_at) where publish_status = 'pending';

-- ---------------------------------------------------------------- settings
create table public.settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  lane_weights jsonb not null default '{"delivery":3,"people":3,"ai":2,"data":1}',
  nudge_threshold int not null default 3,
  posting_windows jsonb not null default
    '{"posts_per_week":[1,2],"min_gap_days":1,"windows":[{"name":"morning","start":"08:00","end":"10:00"},{"name":"lunch","start":"11:30","end":"13:30"}],"weekdays_only":true}',
  timezone text not null default 'America/New_York',
  weight_cap numeric not null default 1.0,
  -- LinkedIn token fields; token is stored encrypted (TOKEN_ENCRYPTION_KEY), never plaintext.
  linkedin_token_encrypted text,
  linkedin_token_expires_at timestamptz,
  linkedin_member_id text
);

-- ---------------------------------------------------------------- topic_suggestions
create table public.topic_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  entry_ids uuid[] not null default '{}',
  digest_item_id uuid references public.digest_items(id) on delete set null,
  lane text not null check (lane in ('delivery','people','ai','data')),
  angle text not null,
  state text not null default 'new' check (state in ('new','used','dismissed'))
);

-- ---------------------------------------------------------------- RLS + updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['entries','aliases','sources','digest_items','drafts','draft_versions',
                           'draft_entries','queue_slots','settings','topic_suggestions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create index %I on public.%I (user_id)', t || '_user_idx', t);
    execute format($p$create policy %I on public.%I for all to authenticated
                      using (user_id = auth.uid()) with check (user_id = auth.uid())$p$,
                   t || '_owner', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
                   t || '_updated_at', t);
  end loop;
end $$;

-- Give every new user a settings row.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.settings (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
