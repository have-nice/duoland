-- ============================================================================
-- DUOLAND · Milestone 2 — image messages, private media bucket, unread state
--
-- Design notes
--  * No new table: an image is a row in public.messages with kind = 'image'.
--    The bytes live in the private `chat-images` bucket; only the object path
--    is stored here.
--  * The object path is {space_id}/{message_id}/{filename}. The CHECK
--    constraint below ties the path to the row's own space and id, so an image
--    message can never reference another space's object.
--  * The client generates the message id (crypto.randomUUID) before upload, so
--    the file can be uploaded to the final path and cancelled/removed cleanly.
--  * Unread state needs no new table either: read_at already exists and
--    mark_messages_read() writes it. A partial index makes the count cheap.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- messages: attachment columns
-- ---------------------------------------------------------------------------
alter table public.messages
  add column if not exists kind text not null default 'text',
  add column if not exists storage_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_mime text,
  add column if not exists attachment_bytes bigint;

-- Replaces the Milestone 1 body-only constraints: text keeps a 1..4000 body,
-- an image message has an empty body and a complete attachment record.
alter table public.messages drop constraint if exists messages_body_length;
alter table public.messages drop constraint if exists messages_body_trimmed;
alter table public.messages drop constraint if exists messages_shape;
alter table public.messages drop constraint if exists messages_kind;

alter table public.messages
  add constraint messages_kind check (kind in ('text', 'image')),
  add constraint messages_shape check (
    (
      kind = 'text'
      and char_length(body) between 1 and 4000
      and body = btrim(body)
      and storage_path is null
      and attachment_name is null
      and attachment_mime is null
      and attachment_bytes is null
    )
    or (
      kind = 'image'
      and body = ''
      and storage_path is not null
      and attachment_name is not null
      and attachment_mime in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')
      and attachment_bytes between 1 and 10485760
      -- path is bound to this row: <space_id>/<message_id>/<filename>
      and storage_path like space_id::text || '/' || id::text || '/%'
      and storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'
    )
  );

-- One object per message.
create unique index if not exists messages_storage_path_key
  on public.messages (storage_path)
  where storage_path is not null;

-- Cheap unread counting (never counts the caller's own messages).
create index if not exists messages_unread_idx
  on public.messages (space_id)
  where read_at is null;

-- New insertable columns. Everything else (seq, created_at, delivered_at,
-- read_at) stays non-writable for clients.
grant insert (id, kind, storage_path, attachment_name, attachment_mime, attachment_bytes)
  on public.messages to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: private `chat-images` bucket (10 MiB, 4 image types)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-images',
  'chat-images',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Read: only the two members of the space named in the path's first segment.
drop policy if exists "chat-images: members read" on storage.objects;
create policy "chat-images: members read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-images'
    and public.is_space_member(public.try_uuid(split_part(name, '/', 1)))
  );

-- Upload: only into your own space, into a path of the expected shape.
drop policy if exists "chat-images: members upload" on storage.objects;
create policy "chat-images: members upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-images'
    and public.is_space_member(public.try_uuid(split_part(name, '/', 1)))
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'
  );

-- Delete: a member may remove an orphan object (upload cancelled before the
-- message row existed) or an object that belongs to a message they sent.
drop policy if exists "chat-images: members delete own" on storage.objects;
create policy "chat-images: members delete own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'chat-images'
    and public.is_space_member(public.try_uuid(split_part(name, '/', 1)))
    and (
      not exists (
        select 1 from public.messages m
         where m.id = public.try_uuid(split_part(name, '/', 2))
      )
      or exists (
        select 1 from public.messages m
         where m.id = public.try_uuid(split_part(name, '/', 2))
           and m.sender_id = (select auth.uid())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Unread counter for the signed-in user's one space
-- ---------------------------------------------------------------------------
create or replace function public.unread_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int
    from public.messages m
    join public.space_members sm
      on sm.space_id = m.space_id
     and sm.user_id = auth.uid()
   where m.sender_id <> auth.uid()
     and m.read_at is null;
$$;

revoke all on function public.unread_count() from public, anon;
grant execute on function public.unread_count() to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: the app opens a lightweight `inbox:<space_id>` channel on every
-- private page (not only in the chat) so unread badges update live. Same
-- authorisation rule as the chat channel: only that space's two members.
-- ---------------------------------------------------------------------------
drop policy if exists "duoland: members receive inbox channel" on realtime.messages;
create policy "duoland: members receive inbox channel"
  on realtime.messages
  for select to authenticated
  using (
    realtime.topic() like 'inbox:%'
    and public.is_space_member(public.try_uuid(substring(realtime.topic() from 7)))
  );
