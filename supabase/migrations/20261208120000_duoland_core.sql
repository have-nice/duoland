-- ============================================================================
-- DUOLAND · core schema (milestone 1)
-- Postgres / Supabase migration.
--
-- Design notes
--  * One DUOLAND space holds at most two members. This is enforced in the
--    database (row lock + count + CHECK constraint), never in the UI.
--  * A user can belong to exactly one space: UNIQUE (user_id) on space_members.
--  * Memberships and invitations are only ever written by SECURITY DEFINER
--    functions. Authenticated clients have no INSERT/UPDATE/DELETE grants on
--    those tables, so the UI cannot bypass the rules.
--  * Every table is protected by Row Level Security.
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

-- Safe text -> uuid cast. Returns null instead of raising; used when parsing
-- storage paths and realtime topics, where client controlled input arrives.
create or replace function public.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
as $$
begin
  if p_value is null then
    return null;
  end if;
  return p_value::uuid;
exception
  when others then
    return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text,
  avatar_path text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint profiles_username_format
    check (username is null or username ~ '^[a-zA-Z0-9_]{3,20}$')
);

-- Case-insensitive uniqueness without relying on the citext extension.
create unique index profiles_username_lower_key
  on public.profiles (lower(username))
  where username is not null;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Every auth user gets a profile row. Username is chosen during onboarding
-- (Initial Setup), so signing up can never fail because of a taken username.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- spaces / space_members
-- ---------------------------------------------------------------------------
create table public.spaces (
  id           uuid primary key default gen_random_uuid(),
  created_by   uuid not null references auth.users (id) on delete cascade,
  member_count smallint not null default 0,
  created_at   timestamptz not null default now(),
  constraint spaces_max_two_members check (member_count between 0 and 2)
);

create table public.space_members (
  space_id  uuid not null references public.spaces (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  role      text not null default 'member' check (role in ('owner', 'partner')),
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id),
  -- one exclusive DUOLAND connection per user
  constraint space_members_one_space_per_user unique (user_id)
);

create index space_members_space_id_idx on public.space_members (space_id);

-- The hard two-person rule.
-- The row lock on the parent space serialises concurrent joins: a second
-- transaction waits for the first one to commit, then sees the updated member
-- count and is rejected. Safe under simultaneous join attempts.
create or replace function public.enforce_space_capacity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_members integer;
begin
  perform 1 from public.spaces where id = new.space_id for update;

  if not found then
    raise exception 'SPACE_NOT_FOUND';
  end if;

  select count(*) into v_members
    from public.space_members
   where space_id = new.space_id;

  if v_members >= 2 then
    raise exception 'SPACE_FULL';
  end if;

  return new;
end;
$$;

create trigger space_members_enforce_capacity
  before insert on public.space_members
  for each row execute function public.enforce_space_capacity();

create or replace function public.sync_space_member_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.spaces
       set member_count = member_count + 1
     where id = new.space_id;
  elsif tg_op = 'DELETE' then
    update public.spaces
       set member_count = greatest(member_count - 1, 0)
     where id = old.space_id;
  end if;
  return null;
end;
$$;

create trigger space_members_sync_count
  after insert or delete on public.space_members
  for each row execute function public.sync_space_member_count();

-- ---------------------------------------------------------------------------
-- invitations
-- ---------------------------------------------------------------------------
create table public.invitations (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.spaces (id) on delete cascade,
  code       text not null unique,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_at    timestamptz,
  used_by    uuid references auth.users (id) on delete set null,
  constraint invitations_code_format
    check (code ~ '^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$')
);

create index invitations_space_id_idx on public.invitations (space_id);

-- At most one outstanding invitation per space.
create unique index invitations_one_open_per_space
  on public.invitations (space_id)
  where used_at is null;

-- 75 bits of entropy (15 chars from a 32 char alphabet, no modulo bias),
-- generated inside the database so codes are never guessable from the client.
create or replace function public.generate_invite_code()
returns text
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(15);
  v_chars text := '';
  i integer;
begin
  for i in 0..14 loop
    v_chars := v_chars || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;

  return substr(v_chars, 1, 5) || '-' || substr(v_chars, 6, 5) || '-' || substr(v_chars, 11, 5);
end;
$$;

-- Attempt log: backend-enforced rate limit for invite code guessing.
create table public.invitation_attempts (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);

create index invitation_attempts_user_time_idx
  on public.invitation_attempts (user_id, attempted_at desc);

-- ---------------------------------------------------------------------------
-- messages
-- ---------------------------------------------------------------------------
create table public.messages (
  id           uuid primary key default gen_random_uuid(),
  -- monotonic per-table ordering, used for stable "load older" pagination
  seq          bigint generated always as identity unique,
  space_id     uuid not null references public.spaces (id) on delete cascade,
  sender_id    uuid not null references auth.users (id) on delete cascade,
  body         text not null,
  created_at   timestamptz not null default clock_timestamp(),
  delivered_at timestamptz,
  read_at      timestamptz,
  constraint messages_body_length check (char_length(body) between 1 and 4000),
  constraint messages_body_trimmed check (body = btrim(body))
);

create index messages_space_seq_idx on public.messages (space_id, seq desc);
create index messages_sender_idx on public.messages (sender_id);

-- ---------------------------------------------------------------------------
-- Authorisation helpers
-- (SECURITY DEFINER so RLS policies on space_members do not recurse)
-- ---------------------------------------------------------------------------
create or replace function public.is_space_member(p_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.space_members
     where space_id = p_space_id
       and user_id = auth.uid()
  );
$$;

create or replace function public.shares_space(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.space_members me
      join public.space_members them on them.space_id = me.space_id
     where me.user_id = auth.uid()
       and them.user_id = p_user_id
  );
$$;

create or replace function public.my_space_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select space_id from public.space_members where user_id = auth.uid() limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.spaces              enable row level security;
alter table public.space_members       enable row level security;
alter table public.invitations         enable row level security;
alter table public.invitation_attempts enable row level security;
alter table public.messages            enable row level security;

-- profiles: only yourself and your partner
create policy "profiles: read self or partner"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_space(id));

create policy "profiles: update self"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- spaces: members only
create policy "spaces: read own space"
  on public.spaces for select to authenticated
  using (public.is_space_member(id));

-- memberships: members only, writes happen through RPCs
create policy "space_members: read own space"
  on public.space_members for select to authenticated
  using (public.is_space_member(space_id));

-- invitations: members only (the partner should not see the used code)
create policy "invitations: read own space"
  on public.invitations for select to authenticated
  using (public.is_space_member(space_id));

-- messages: readable/writable by the two members of that space only
create policy "messages: read own space"
  on public.messages for select to authenticated
  using (public.is_space_member(space_id));

create policy "messages: insert as self in own space"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_space_member(space_id)
    -- receipts can never be pre-filled by the sender
    and delivered_at is null
    and read_at is null
  );

-- invitation_attempts: no policies at all -> only the SECURITY DEFINER
-- functions below may touch it.

-- ---------------------------------------------------------------------------
-- Grants (least privilege; anon gets nothing at all)
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.spaces, public.space_members,
              public.invitations, public.messages, public.invitation_attempts
  from anon;

grant select on public.profiles, public.spaces, public.space_members,
                public.invitations, public.messages
  to authenticated;

grant update (username, avatar_path) on public.profiles to authenticated;

grant insert (space_id, sender_id, body) on public.messages to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: create_space()
-- First registered user creates a space and receives its first invite code.
-- ---------------------------------------------------------------------------
create or replace function public.create_space()
returns table (space_id uuid, invite_code text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid        uuid := auth.uid();
  v_username   text;
  v_space_id   uuid;
  v_code       text;
  v_attempt    integer := 0;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select username into v_username from public.profiles where id = v_uid;

  if v_username is null then
    raise exception 'USERNAME_REQUIRED';
  end if;

  if exists (select 1 from public.space_members where user_id = v_uid) then
    raise exception 'ALREADY_IN_SPACE';
  end if;

  insert into public.spaces (created_by) values (v_uid)
  returning id into v_space_id;

  insert into public.space_members (space_id, user_id, role)
  values (v_space_id, v_uid, 'owner');

  loop
    v_attempt := v_attempt + 1;
    v_code := public.generate_invite_code();
    begin
      insert into public.invitations (space_id, created_by, code)
      values (v_space_id, v_uid, v_code);
      exit;
    exception
      when unique_violation then
        if v_attempt >= 5 then
          raise exception 'INVITE_GENERATION_FAILED';
        end if;
    end;
  end loop;

  return query select v_space_id, v_code;
exception
  when unique_violation then
    -- unique(user_id) fired: the same user created a space concurrently
    raise exception 'ALREADY_IN_SPACE';
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: join_space(code)
-- Second (and only second) member joins with an invite code.
--
-- Returns jsonb {ok: true, space_id} or {ok: false, error: 'INVALID_CODE' |
-- 'CODE_ALREADY_USED' | 'CODE_EXPIRED' | 'ALREADY_IN_SPACE' | 'SPACE_FULL'}.
--
-- Failures are returned rather than raised on purpose: an exception would roll
-- back the attempt row inserted above, and a rate limiter that forgets its
-- failures is not a rate limiter. Only the two conditions below raise, and both
-- happen before the attempt is recorded.
-- ---------------------------------------------------------------------------
create or replace function public.join_space(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_code     text := upper(btrim(coalesce(p_code, '')));
  v_attempts integer;
  v_invite   public.invitations%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  -- rate limit: max 8 attempts per rolling 10 minutes per user
  select count(*) into v_attempts
    from public.invitation_attempts
   where user_id = v_uid
     and attempted_at > now() - interval '10 minutes';

  if v_attempts >= 8 then
    raise exception 'TOO_MANY_ATTEMPTS';
  end if;

  insert into public.invitation_attempts (user_id) values (v_uid);

  if exists (select 1 from public.space_members where user_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_IN_SPACE');
  end if;

  -- lock the invite row: concurrent joins with the same code serialise here
  select * into v_invite
    from public.invitations
   where code = v_code
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'INVALID_CODE');
  end if;

  if v_invite.used_at is not null then
    return jsonb_build_object('ok', false, 'error', 'CODE_ALREADY_USED');
  end if;

  if v_invite.expires_at <= now() then
    return jsonb_build_object('ok', false, 'error', 'CODE_EXPIRED');
  end if;

  -- Sub-transaction: a rejected membership (unique(user_id) or the capacity
  -- trigger) rolls back only this insert, so the attempt still counts.
  begin
    insert into public.space_members (space_id, user_id, role)
    values (v_invite.space_id, v_uid, 'partner');
  exception
    when unique_violation then
      return jsonb_build_object('ok', false, 'error', 'ALREADY_IN_SPACE');
    when raise_exception then
      return jsonb_build_object('ok', false, 'error', 'SPACE_FULL');
  end;

  update public.invitations
     set used_at = now(), used_by = v_uid
   where id = v_invite.id;

  delete from public.invitation_attempts where user_id = v_uid;

  return jsonb_build_object('ok', true, 'space_id', v_invite.space_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: rotate_invite()
-- Owner can mint a fresh code (e.g. the previous one expired or leaked).
-- ---------------------------------------------------------------------------
create or replace function public.rotate_invite()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_space_id uuid;
  v_code     text;
  v_attempt  integer := 0;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select space_id into v_space_id
    from public.space_members
   where user_id = v_uid and role = 'owner';

  if v_space_id is null then
    raise exception 'NOT_SPACE_OWNER';
  end if;

  if (select member_count from public.spaces where id = v_space_id) >= 2 then
    raise exception 'SPACE_FULL';
  end if;

  delete from public.invitations
   where space_id = v_space_id and used_at is null;

  loop
    v_attempt := v_attempt + 1;
    v_code := public.generate_invite_code();
    begin
      insert into public.invitations (space_id, created_by, code)
      values (v_space_id, v_uid, v_code);
      exit;
    exception
      when unique_violation then
        if v_attempt >= 5 then
          raise exception 'INVITE_GENERATION_FAILED';
        end if;
    end;
  end loop;

  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPCs: delivery / read receipts
-- Only the recipient can advance receipts; enforced server side.
-- ---------------------------------------------------------------------------
create or replace function public.mark_messages_delivered(p_space_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  if not public.is_space_member(p_space_id) then
    raise exception 'FORBIDDEN';
  end if;

  update public.messages
     set delivered_at = now()
   where space_id = p_space_id
     and sender_id <> auth.uid()
     and delivered_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.mark_messages_read(p_space_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  if not public.is_space_member(p_space_id) then
    raise exception 'FORBIDDEN';
  end if;

  update public.messages
     set delivered_at = coalesce(delivered_at, now()),
         read_at = now()
   where space_id = p_space_id
     and sender_id <> auth.uid()
     and read_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function grants
-- ---------------------------------------------------------------------------
revoke all on function public.generate_invite_code() from public, anon, authenticated;
revoke all on function public.create_space() from public, anon;
revoke all on function public.join_space(text) from public, anon;
revoke all on function public.rotate_invite() from public, anon;
revoke all on function public.mark_messages_delivered(uuid) from public, anon;
revoke all on function public.mark_messages_read(uuid) from public, anon;
revoke all on function public.is_space_member(uuid) from public, anon;
revoke all on function public.shares_space(uuid) from public, anon;
revoke all on function public.my_space_id() from public, anon;
revoke all on function public.try_uuid(text) from public, anon;

grant execute on function public.create_space() to authenticated;
grant execute on function public.join_space(text) to authenticated;
grant execute on function public.rotate_invite() to authenticated;
grant execute on function public.mark_messages_delivered(uuid) to authenticated;
grant execute on function public.mark_messages_read(uuid) to authenticated;

-- Evaluated inside RLS policies as the signed-in user, so they need EXECUTE.
-- They only ever describe the caller's own membership, and leaking nothing:
-- each returns a boolean about the *current* user.
grant execute on function public.is_space_member(uuid) to authenticated;
grant execute on function public.shares_space(uuid) to authenticated;
grant execute on function public.try_uuid(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: publish only message rows (RLS still filters every payload)
-- ---------------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception
  when duplicate_object then null;
  when undefined_object then
    raise warning 'publication supabase_realtime not found; enable Realtime for public.messages in the dashboard';
end;
$$;
