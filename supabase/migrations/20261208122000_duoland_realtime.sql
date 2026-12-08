-- ============================================================================
-- DUOLAND · Realtime authorization
--
-- Chat messages use Postgres Changes on public.messages (RLS applies to every
-- payload). Presence and typing indicators use a *private* Realtime channel
-- named "space:<space_uuid>", authorised by the policies below: only the two
-- members of that space may read or publish on it.
--
-- The Realtime setting "Allow public access" only affects non-private
-- channels; these policies are what gate the private ones.
-- ============================================================================

create policy "duoland: members receive space channel"
  on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and realtime.topic() like 'space:%'
    and public.is_space_member(public.try_uuid(substring(realtime.topic() from 7)))
  );

create policy "duoland: members publish to space channel"
  on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and realtime.topic() like 'space:%'
    and public.is_space_member(public.try_uuid(substring(realtime.topic() from 7)))
  );
