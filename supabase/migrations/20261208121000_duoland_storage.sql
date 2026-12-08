-- ============================================================================
-- DUOLAND · avatars bucket (private)
--
-- Object paths are "<user_uuid>/avatar.<ext>". Read access is limited to the
-- owner and their one DUOLAND partner; the app renders avatars through
-- short-lived signed URLs generated on the server.
-- ============================================================================

do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values (
    'avatars',
    'avatars',
    false,
    2097152, -- 2 MiB
    array['image/png', 'image/jpeg', 'image/webp']
  )
  on conflict (id) do nothing;

  create policy "avatars: read own or partner"
    on storage.objects for select to authenticated
    using (
      bucket_id = 'avatars'
      and (
        public.try_uuid(split_part(name, '/', 1)) = auth.uid()
        or public.shares_space(public.try_uuid(split_part(name, '/', 1)))
      )
    );

  create policy "avatars: write own folder"
    on storage.objects for insert to authenticated
    with check (
      bucket_id = 'avatars'
      and split_part(name, '/', 1) = auth.uid()::text
    );

  create policy "avatars: update own folder"
    on storage.objects for update to authenticated
    using (
      bucket_id = 'avatars'
      and split_part(name, '/', 1) = auth.uid()::text
    )
    with check (
      bucket_id = 'avatars'
      and split_part(name, '/', 1) = auth.uid()::text
    );

  create policy "avatars: delete own folder"
    on storage.objects for delete to authenticated
    using (
      bucket_id = 'avatars'
      and split_part(name, '/', 1) = auth.uid()::text
    );
exception
  when undefined_table then
    raise warning 'storage schema not found: create the "avatars" bucket manually and add the same policies';
  when duplicate_object then
    null;
end;
$$;
