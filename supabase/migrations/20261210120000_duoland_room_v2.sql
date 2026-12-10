-- ============================================================================
-- DUOLAND · Our Room V2 — shared isometric dollhouse
--
-- Design notes
--  * Completely separate from the Milestone 3 room: new `room_v2_*` tables,
--    new realtime topic. `rooms`, `room_items` and `room_notes` are untouched.
--  * One configuration per space: `room_v2_configurations.space_id` is the
--    primary key, so a second row for the same space is impossible.
--  * The room is a fixed 24 x 24 tile grid. Coordinates are integer cells, so
--    every screen (phone or desktop) derives the same layout. The room size is
--    a CHECK range, not a schema shape: widening it later is a new migration.
--  * Stale-write protection: every row has `revision`. A BEFORE UPDATE trigger
--    accepts only `old.revision + 1`, and the app filters on the revision it
--    loaded. An old revision therefore matches no row (rejected), and a replay
--    that does not advance the counter raises STALE_REVISION.
--  * Sprites are static files in `public/room-v2/`. The database stores only
--    catalogue keys and a palette index, never image bytes.
--  * Room-wide interaction state (window, curtains, lamp mood, screen) lives in
--    `room_v2_configurations.shared_state`; per-object switches (one lamp of
--    several) live in that object's `state` column. Both are shared rows, so
--    both members see the same thing.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- room_v2_configurations: wall, floor, light, time of day, shared switches
-- ---------------------------------------------------------------------------
create table if not exists public.room_v2_configurations (
  space_id    uuid primary key references public.spaces (id) on delete cascade,
  wallpaper   text not null default 'cream_paper'
              check (wallpaper in ('cream_paper', 'sage_stripe', 'rose_floral', 'wood_panel')),
  floor       text not null default 'oak_plank'
              check (floor in ('oak_plank', 'walnut_plank', 'checker_tile', 'stone_tile')),
  lighting    text not null default 'lamp_warm'
              check (lighting in ('lamp_warm', 'sunset', 'night_lamp', 'morning')),
  time_of_day text not null default 'dusk'
              check (time_of_day in ('dawn', 'day', 'dusk', 'night')),
  palette     text not null default 'default'
              check (palette in ('default', 'cozy', 'mint')),
  -- Room-wide switches that both members share: {"window_open": true, ...}
  shared_state jsonb not null default '{}'::jsonb
              check (jsonb_typeof(shared_state) = 'object' and octet_length(shared_state::text) <= 600),
  revision    bigint not null default 1 check (revision >= 1),
  updated_by  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- room_v2_objects: furniture, wall pieces and decor placed on the tile grid
-- ---------------------------------------------------------------------------
create table if not exists public.room_v2_objects (
  id           uuid primary key default gen_random_uuid(),
  space_id     uuid not null references public.spaces (id) on delete cascade,
  catalogue_id text not null check (catalogue_id ~ '^[a-z0-9_]{3,40}$'),
  layer        text not null default 'floor'
               check (layer in ('floor', 'rug', 'wall', 'decor', 'surface')),
  cell_x       smallint not null check (cell_x between 0 and 23),
  cell_y       smallint not null check (cell_y between 0 and 23),
  elevation    smallint not null default 0 check (elevation between 0 and 8),
  rotation     smallint not null default 0 check (rotation in (0, 90, 180, 270)),
  flip         boolean not null default false,
  recolor      smallint not null default 0 check (recolor between 0 and 7),
  -- Per-object state that must survive a reload: {"on": true} for one lamp.
  state        jsonb not null default '{}'::jsonb
               check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 400),
  -- Manual tie-breaker for the depth sort, so two pieces on one cell stack.
  z_bias       smallint not null default 0 check (z_bias between -4 and 4),
  revision     bigint not null default 1 check (revision >= 1),
  created_by   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_by   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  updated_at   timestamptz not null default now()
);

create index if not exists room_v2_objects_space_depth_idx
  on public.room_v2_objects (space_id, layer, cell_y, cell_x);

create index if not exists room_v2_objects_space_updated_idx
  on public.room_v2_objects (space_id, updated_at);

-- ---------------------------------------------------------------------------
-- room_v2_notes: sticky notes on the floor or the wall
-- ---------------------------------------------------------------------------
create table if not exists public.room_v2_notes (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.spaces (id) on delete cascade,
  body       text not null
             check (char_length(body) between 1 and 280 and body = btrim(body)),
  color      text not null default 'butter'
             check (color in ('butter', 'peach', 'mint', 'lilac', 'sky', 'rose')),
  face       text not null default 'wall' check (face in ('wall', 'floor')),
  cell_x     smallint not null check (cell_x between 0 and 23),
  cell_y     smallint not null check (cell_y between 0 and 23),
  rotation   smallint not null default 0 check (rotation in (0, 90, 180, 270)),
  revision   bigint not null default 1 check (revision >= 1),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  updated_at timestamptz not null default now()
);

create index if not exists room_v2_notes_space_created_idx
  on public.room_v2_notes (space_id, created_at);

-- ---------------------------------------------------------------------------
-- room_v2_character_states: the durable look of each character.
-- Walking is ephemeral Realtime broadcast; only the look is stored.
-- ---------------------------------------------------------------------------
create table if not exists public.room_v2_character_states (
  space_id   uuid not null references public.spaces (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  sprite_key text not null default 'resident_default'
             check (sprite_key ~ '^[a-z0-9_]{3,40}$'),
  palette    smallint not null default 0 check (palette between 0 and 7),
  facing     text not null default 's'
             check (facing in ('n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw')),
  pose       text not null default 'idle' check (pose in ('idle', 'sit', 'lie', 'read')),
  home_cell_x smallint not null default 8 check (home_cell_x between 0 and 23),
  home_cell_y smallint not null default 14 check (home_cell_y between 0 and 23),
  revision   bigint not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (space_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Timestamps and the revision guard
--
-- Contract for every UPDATE: send `revision = <loaded revision> + 1` and filter
-- on the loaded revision (`.eq('revision', expected)`). The filter rejects an
-- outdated writer with zero rows; this trigger rejects a write that does not
-- advance the counter at all.
-- ---------------------------------------------------------------------------
create or replace function public.room_v2_guard_revision()
returns trigger
language plpgsql
as $$
begin
  if new.revision is distinct from old.revision + 1 then
    raise exception 'STALE_REVISION'
      using hint = 'Send revision = ' || (old.revision + 1)::text
                   || ' and filter on the revision you loaded.';
  end if;
  return new;
end;
$$;

drop trigger if exists room_v2_configurations_guard_revision on public.room_v2_configurations;
create trigger room_v2_configurations_guard_revision
  before update on public.room_v2_configurations
  for each row execute function public.room_v2_guard_revision();

drop trigger if exists room_v2_objects_guard_revision on public.room_v2_objects;
create trigger room_v2_objects_guard_revision
  before update on public.room_v2_objects
  for each row execute function public.room_v2_guard_revision();

drop trigger if exists room_v2_notes_guard_revision on public.room_v2_notes;
create trigger room_v2_notes_guard_revision
  before update on public.room_v2_notes
  for each row execute function public.room_v2_guard_revision();

drop trigger if exists room_v2_character_states_guard_revision on public.room_v2_character_states;
create trigger room_v2_character_states_guard_revision
  before update on public.room_v2_character_states
  for each row execute function public.room_v2_guard_revision();

drop trigger if exists room_v2_configurations_set_updated_at on public.room_v2_configurations;
create trigger room_v2_configurations_set_updated_at
  before update on public.room_v2_configurations
  for each row execute function public.set_updated_at();

drop trigger if exists room_v2_objects_set_updated_at on public.room_v2_objects;
create trigger room_v2_objects_set_updated_at
  before update on public.room_v2_objects
  for each row execute function public.set_updated_at();

drop trigger if exists room_v2_notes_set_updated_at on public.room_v2_notes;
create trigger room_v2_notes_set_updated_at
  before update on public.room_v2_notes
  for each row execute function public.set_updated_at();

drop trigger if exists room_v2_character_states_set_updated_at on public.room_v2_character_states;
create trigger room_v2_character_states_set_updated_at
  before update on public.room_v2_character_states
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security: only the two members of the space, and only as themselves
-- ---------------------------------------------------------------------------
alter table public.room_v2_configurations  enable row level security;
alter table public.room_v2_objects         enable row level security;
alter table public.room_v2_notes           enable row level security;
alter table public.room_v2_character_states enable row level security;

drop policy if exists "room_v2_configurations: read own space" on public.room_v2_configurations;
create policy "room_v2_configurations: read own space"
  on public.room_v2_configurations for select to authenticated
  using (public.is_space_member(space_id));

drop policy if exists "room_v2_configurations: insert own space" on public.room_v2_configurations;
create policy "room_v2_configurations: insert own space"
  on public.room_v2_configurations for insert to authenticated
  with check (public.is_space_member(space_id) and updated_by = (select auth.uid()));

drop policy if exists "room_v2_configurations: update own space" on public.room_v2_configurations;
create policy "room_v2_configurations: update own space"
  on public.room_v2_configurations for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id) and updated_by = (select auth.uid()));

drop policy if exists "room_v2_objects: read own space" on public.room_v2_objects;
create policy "room_v2_objects: read own space"
  on public.room_v2_objects for select to authenticated
  using (public.is_space_member(space_id));

drop policy if exists "room_v2_objects: insert own space" on public.room_v2_objects;
create policy "room_v2_objects: insert own space"
  on public.room_v2_objects for insert to authenticated
  with check (
    public.is_space_member(space_id)
    and created_by = (select auth.uid())
    and updated_by = (select auth.uid())
  );

drop policy if exists "room_v2_objects: update own space" on public.room_v2_objects;
create policy "room_v2_objects: update own space"
  on public.room_v2_objects for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id) and updated_by = (select auth.uid()));

drop policy if exists "room_v2_objects: delete own space" on public.room_v2_objects;
create policy "room_v2_objects: delete own space"
  on public.room_v2_objects for delete to authenticated
  using (public.is_space_member(space_id));

drop policy if exists "room_v2_notes: read own space" on public.room_v2_notes;
create policy "room_v2_notes: read own space"
  on public.room_v2_notes for select to authenticated
  using (public.is_space_member(space_id));

drop policy if exists "room_v2_notes: insert own space" on public.room_v2_notes;
create policy "room_v2_notes: insert own space"
  on public.room_v2_notes for insert to authenticated
  with check (
    public.is_space_member(space_id)
    and created_by = (select auth.uid())
    and updated_by = (select auth.uid())
  );

drop policy if exists "room_v2_notes: update own space" on public.room_v2_notes;
create policy "room_v2_notes: update own space"
  on public.room_v2_notes for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id) and updated_by = (select auth.uid()));

drop policy if exists "room_v2_notes: delete own space" on public.room_v2_notes;
create policy "room_v2_notes: delete own space"
  on public.room_v2_notes for delete to authenticated
  using (public.is_space_member(space_id));

drop policy if exists "room_v2_character_states: read own space" on public.room_v2_character_states;
create policy "room_v2_character_states: read own space"
  on public.room_v2_character_states for select to authenticated
  using (public.is_space_member(space_id));

-- A character belongs to exactly one person: nobody writes someone else's row.
drop policy if exists "room_v2_character_states: insert self" on public.room_v2_character_states;
create policy "room_v2_character_states: insert self"
  on public.room_v2_character_states for insert to authenticated
  with check (public.is_space_member(space_id) and user_id = (select auth.uid()));

drop policy if exists "room_v2_character_states: update self" on public.room_v2_character_states;
create policy "room_v2_character_states: update self"
  on public.room_v2_character_states for update to authenticated
  using (public.is_space_member(space_id) and user_id = (select auth.uid()))
  with check (public.is_space_member(space_id) and user_id = (select auth.uid()));

drop policy if exists "room_v2_character_states: delete self" on public.room_v2_character_states;
create policy "room_v2_character_states: delete self"
  on public.room_v2_character_states for delete to authenticated
  using (public.is_space_member(space_id) and user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Grants: least privilege, column by column. Ids, creators, timestamps and the
-- space are never writable by a client.
-- ---------------------------------------------------------------------------
revoke all on public.room_v2_configurations, public.room_v2_objects,
              public.room_v2_notes, public.room_v2_character_states
  from anon;

grant select on public.room_v2_configurations, public.room_v2_objects,
                public.room_v2_notes, public.room_v2_character_states
  to authenticated;

grant insert (space_id, wallpaper, floor, lighting, time_of_day, palette, shared_state, updated_by)
  on public.room_v2_configurations to authenticated;
grant update (wallpaper, floor, lighting, time_of_day, palette, shared_state, revision, updated_by)
  on public.room_v2_configurations to authenticated;

grant insert (space_id, catalogue_id, layer, cell_x, cell_y, elevation, rotation, flip,
              recolor, state, z_bias, created_by, updated_by)
  on public.room_v2_objects to authenticated;
grant update (catalogue_id, layer, cell_x, cell_y, elevation, rotation, flip,
              recolor, state, z_bias, revision, updated_by)
  on public.room_v2_objects to authenticated;
grant delete on public.room_v2_objects to authenticated;

grant insert (space_id, body, color, face, cell_x, cell_y, rotation, created_by, updated_by)
  on public.room_v2_notes to authenticated;
grant update (body, color, face, cell_x, cell_y, rotation, revision, updated_by)
  on public.room_v2_notes to authenticated;
grant delete on public.room_v2_notes to authenticated;

grant insert (space_id, user_id, sprite_key, palette, facing, pose, home_cell_x, home_cell_y)
  on public.room_v2_character_states to authenticated;
grant update (sprite_key, palette, facing, pose, home_cell_x, home_cell_y, revision)
  on public.room_v2_character_states to authenticated;
grant delete on public.room_v2_character_states to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: publish the four room tables. RLS filters every payload for the
-- two members of the space.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['room_v2_configurations', 'room_v2_objects',
                           'room_v2_notes', 'room_v2_character_states']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
      when undefined_object then
        raise warning 'publication supabase_realtime not found; enable Realtime for %', t;
    end;
    execute format('alter table public.%I replica identity full', t);
  end loop;
end;
$$;

-- Private realtime topic for V2 presence and broadcast: room-v2:<space_uuid>.
-- Separate from the Milestone 3 "space:<uuid>" topic so the old room and V2
-- never share presence state.
drop policy if exists "duoland v2: members receive room-v2 channel" on realtime.messages;
create policy "duoland v2: members receive room-v2 channel"
  on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and realtime.topic() like 'room-v2:%'
    and public.is_space_member(public.try_uuid(substring(realtime.topic() from 9)))
  );

drop policy if exists "duoland v2: members publish to room-v2 channel" on realtime.messages;
create policy "duoland v2: members publish to room-v2 channel"
  on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and realtime.topic() like 'room-v2:%'
    and public.is_space_member(public.try_uuid(substring(realtime.topic() from 9)))
  );
