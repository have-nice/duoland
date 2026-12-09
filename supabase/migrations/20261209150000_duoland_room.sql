-- ============================================================================
-- DUOLAND · Milestone 3 — "Our Room"
--
-- Design notes
--  * One room per space: `rooms.space_id` is the primary key, so a second row
--    for the same space is impossible.
--  * No per-frame data: avatars are ephemeral (Realtime broadcast) and are not
--    written to the database. Only what must survive both users leaving is
--    stored: room configuration, placed furniture and sticky notes.
--  * Coordinates are normalised (0..1) so every screen shows the same layout.
--    x = left → right, y = far wall → front of the room.
--  * Updates are per item and per field (the app sends only what changed), so
--    one person moving the sofa can never revert the other person's wallpaper.
--  * Every table is protected by RLS with the same membership test used by
--    messages, and every coordinate/rotation/dimension is a CHECK constraint.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- rooms: one row per space (theme, wallpaper, floor, lighting, decoration)
-- ---------------------------------------------------------------------------
create table if not exists public.rooms (
  space_id    uuid primary key references public.spaces (id) on delete cascade,
  wallpaper   text not null default 'aurora'
              check (wallpaper in ('aurora', 'blush', 'meadow', 'starry', 'linen')),
  floor       text not null default 'oak'
              check (floor in ('oak', 'marble', 'carpet', 'tile')),
  theme       text not null default 'violet'
              check (theme in ('violet', 'amber', 'rose', 'mint')),
  time_of_day text not null default 'night'
              check (time_of_day in ('day', 'night')),
  decor       text not null default 'fairy_lights'
              check (decor in ('fairy_lights', 'garland', 'stars', 'plants', 'none')),
  updated_at  timestamptz not null default now(),
  updated_by  uuid not null default auth.uid() references auth.users (id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- room_items: placed furniture
-- ---------------------------------------------------------------------------
create table if not exists public.room_items (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.spaces (id) on delete cascade,
  kind       text not null
             check (kind in ('bed', 'sofa', 'chair', 'table', 'desk', 'bookshelf',
                             'lamp', 'plant', 'rug', 'wall_art', 'picture', 'computer')),
  variant    text not null default 'default'
             check (variant in ('default', 'light', 'dark', 'blush', 'sage')),
  x          double precision not null check (x >= 0 and x <= 1),
  y          double precision not null check (y >= 0 and y <= 1),
  z          smallint not null default 0 check (z between 0 and 20),
  rotation   smallint not null default 0 check (rotation in (0, 90, 180, 270)),
  flip       boolean not null default false,
  -- Only interaction state that must survive a reload: lamp on/off, screen on.
  state      jsonb not null default '{}'::jsonb
             check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 400),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists room_items_space_idx
  on public.room_items (space_id, y, x);

-- ---------------------------------------------------------------------------
-- room_notes: sticky notes
-- ---------------------------------------------------------------------------
create table if not exists public.room_notes (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.spaces (id) on delete cascade,
  body       text not null
             check (char_length(body) between 1 and 280 and body = btrim(body)),
  color      text not null default 'lilac'
             check (color in ('lilac', 'rose', 'mint', 'amber')),
  x          double precision not null check (x >= 0 and x <= 1),
  y          double precision not null check (y >= 0 and y <= 1),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists room_notes_space_idx
  on public.room_notes (space_id, created_at);

-- ---------------------------------------------------------------------------
-- updated_at maintenance (reuses the Milestone 1 helper)
-- ---------------------------------------------------------------------------
drop trigger if exists rooms_set_updated_at on public.rooms;
create trigger rooms_set_updated_at
  before update on public.rooms
  for each row execute function public.set_updated_at();

drop trigger if exists room_items_set_updated_at on public.room_items;
create trigger room_items_set_updated_at
  before update on public.room_items
  for each row execute function public.set_updated_at();

drop trigger if exists room_notes_set_updated_at on public.room_notes;
create trigger room_notes_set_updated_at
  before update on public.room_notes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security: only the two members of the room's space
-- ---------------------------------------------------------------------------
alter table public.rooms      enable row level security;
alter table public.room_items enable row level security;
alter table public.room_notes enable row level security;

drop policy if exists "rooms: read own space" on public.rooms;
create policy "rooms: read own space"
  on public.rooms for select to authenticated
  using (public.is_space_member(space_id));

drop policy if exists "rooms: insert own space" on public.rooms;
create policy "rooms: insert own space"
  on public.rooms for insert to authenticated
  with check (public.is_space_member(space_id) and updated_by = (select auth.uid()));

drop policy if exists "rooms: update own space" on public.rooms;
create policy "rooms: update own space"
  on public.rooms for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id) and updated_by = (select auth.uid()));

drop policy if exists "room_items: read own space" on public.room_items;
create policy "room_items: read own space"
  on public.room_items for select to authenticated
  using (public.is_space_member(space_id));

drop policy if exists "room_items: insert own space" on public.room_items;
create policy "room_items: insert own space"
  on public.room_items for insert to authenticated
  with check (public.is_space_member(space_id) and created_by = (select auth.uid()));

drop policy if exists "room_items: update own space" on public.room_items;
create policy "room_items: update own space"
  on public.room_items for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id));

drop policy if exists "room_items: delete own space" on public.room_items;
create policy "room_items: delete own space"
  on public.room_items for delete to authenticated
  using (public.is_space_member(space_id));

drop policy if exists "room_notes: read own space" on public.room_notes;
create policy "room_notes: read own space"
  on public.room_notes for select to authenticated
  using (public.is_space_member(space_id));

drop policy if exists "room_notes: insert own space" on public.room_notes;
create policy "room_notes: insert own space"
  on public.room_notes for insert to authenticated
  with check (public.is_space_member(space_id) and created_by = (select auth.uid()));

drop policy if exists "room_notes: update own space" on public.room_notes;
create policy "room_notes: update own space"
  on public.room_notes for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id));

drop policy if exists "room_notes: delete own space" on public.room_notes;
create policy "room_notes: delete own space"
  on public.room_notes for delete to authenticated
  using (public.is_space_member(space_id));

-- ---------------------------------------------------------------------------
-- Grants: least privilege, column by column.
-- Clients may never write ids, timestamps, creators or the space itself.
-- ---------------------------------------------------------------------------
revoke all on public.rooms, public.room_items, public.room_notes from anon;

grant select on public.rooms, public.room_items, public.room_notes to authenticated;

grant insert (space_id, wallpaper, floor, theme, time_of_day, decor, updated_by)
  on public.rooms to authenticated;
grant update (wallpaper, floor, theme, time_of_day, decor, updated_by)
  on public.rooms to authenticated;

grant insert (space_id, kind, variant, x, y, z, rotation, flip, state, created_by)
  on public.room_items to authenticated;
grant update (variant, x, y, z, rotation, flip, state) on public.room_items to authenticated;
grant delete on public.room_items to authenticated;

grant insert (space_id, body, color, x, y, created_by) on public.room_notes to authenticated;
grant update (body, color, x, y) on public.room_notes to authenticated;
grant delete on public.room_notes to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: publish room rows. RLS filters every payload for the two members.
-- ---------------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.rooms;
exception
  when duplicate_object then null;
  when undefined_object then
    raise warning 'publication supabase_realtime not found; enable Realtime for public.rooms';
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.room_items;
exception
  when duplicate_object then null;
  when undefined_object then
    raise warning 'publication supabase_realtime not found; enable Realtime for public.room_items';
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.room_notes;
exception
  when duplicate_object then null;
  when undefined_object then
    raise warning 'publication supabase_realtime not found; enable Realtime for public.room_notes';
end;
$$;

-- Realtime needs full row images to apply UPDATE payloads (a partial replica
-- identity would deliver only changed columns).
alter table public.rooms      replica identity full;
alter table public.room_items replica identity full;
alter table public.room_notes replica identity full;
