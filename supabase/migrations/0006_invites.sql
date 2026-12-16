-- Invite-only accounts. The owner creates an invite for a specific email; sign-up is only
-- accepted when it carries the matching one-time token. Enforced in the database, so calling
-- the Supabase Auth API directly with the public anon key cannot bypass it.

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  token_hash text not null unique,            -- sha256 of the token; the token itself is never stored
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz
);
create index invites_email_idx on public.invites (lower(email));

-- No policies: only the service role (the owner's server actions) can read or write invites.
alter table public.invites enable row level security;
revoke all on public.invites from anon, authenticated;

-- Reject sign-ups without a valid invite. The very first account (the owner) is allowed through.
create or replace function public.require_invite() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare
  inv public.invites%rowtype;
  tok text := new.raw_user_meta_data ->> 'invite_token';
begin
  if not exists (select 1 from auth.users) then
    return new;
  end if;
  if tok is null or tok = '' then
    raise exception 'Sign-up is by invitation only' using errcode = 'P0001';
  end if;
  select * into inv from public.invites
   where token_hash = encode(sha256(convert_to(tok, 'utf8')), 'hex')
     and lower(email) = lower(new.email)
     and used_at is null and revoked_at is null and expires_at > now()
   for update;
  if not found then
    raise exception 'Sign-up is by invitation only' using errcode = 'P0001';
  end if;
  update public.invites set used_at = now() where id = inv.id;
  -- Never keep the token on the user record.
  new.raw_user_meta_data := new.raw_user_meta_data - 'invite_token';
  return new;
end $$;

revoke execute on function public.require_invite() from public, anon, authenticated;

create trigger require_invite before insert on auth.users
  for each row execute function public.require_invite();

-- Record who used the invite once the user row exists.
create or replace function public.link_invite_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.invites set used_by = new.id
   where used_at is not null and used_by is null and lower(email) = lower(new.email);
  return new;
end $$;
revoke execute on function public.link_invite_user() from public, anon, authenticated;
create trigger link_invite_user after insert on auth.users
  for each row execute function public.link_invite_user();
