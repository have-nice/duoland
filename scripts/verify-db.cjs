#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * DUOLAND · database verification
 *
 * Boots a throwaway PostgreSQL cluster, recreates the small parts of the
 * Supabase environment the migrations depend on (auth.uid(), storage, realtime),
 * applies `supabase/migrations/*.sql` and then exercises the rules the UI is
 * never trusted with: the two-person cap, one-space-per-user, invite exhaustion,
 * rate limiting, RLS isolation between spaces and receipt permissions.
 *
 * Usage:
 *   npm i -D pg embedded-postgres
 *   node scripts/verify-db.cjs
 *
 * Optional env: PG_PORT (default 55432), PG_DATA_DIR (default ./.pg-test)
 */
const fs = require("node:fs");
const path = require("node:path");

let EmbeddedPostgres;
try {
  EmbeddedPostgres = require("embedded-postgres").default ?? require("embedded-postgres");
} catch {
  console.error("Missing dev dependency. Run: npm i -D pg embedded-postgres");
  process.exit(1);
}
const { Client } = require("pg");

const ROOT = path.resolve(__dirname, "..");
const MIGRATIONS_DIR = path.join(ROOT, "supabase", "migrations");
const PORT = Number(process.env.PG_PORT ?? 55432);
const DATA_DIR = process.env.PG_DATA_DIR ?? path.join(ROOT, ".pg-test");

const STUBS = `
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
grant usage on schema public to anon, authenticated;

-- auth ------------------------------------------------------------------
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb
);
create or replace function auth.uid() returns uuid
language sql stable as $fn$
  select nullif(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub',
    ''
  )::uuid;
$fn$;

-- storage ---------------------------------------------------------------
create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text,
  name text,
  owner uuid
);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to authenticated;

-- realtime --------------------------------------------------------------
create schema if not exists realtime;
create table if not exists realtime.messages (
  id bigint generated always as identity primary key,
  topic text,
  extension text,
  event text,
  payload jsonb,
  private boolean default true,
  inserted_at timestamptz default now()
);
alter table realtime.messages enable row level security;
create or replace function realtime.topic() returns text
language sql stable as $fn$
  select current_setting('duoland.realtime_topic', true);
$fn$;
grant select, insert on realtime.messages to authenticated;
grant usage on schema storage, realtime to authenticated;
`;

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}

async function expectError(promise, matcher) {
  try {
    await promise;
    return false;
  } catch (error) {
    return matcher ? String(error.message).includes(matcher) : true;
  }
}

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: "postgres",
    password: "postgres",
    port: PORT,
    persistent: false,
  });

  // Always start from a clean cluster so reruns are deterministic.
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("duoland");

  const config = { host: "127.0.0.1", port: PORT, user: "postgres", password: "postgres", database: "duoland" };
  const admin = new Client(config);
  admin.on("error", () => {});
  await admin.connect();

  try {
    await admin.query(STUBS);

    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((file) => file.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      await admin.query(sql);
      console.log(`applied  ${file}`);
    }

    // ------------------------------------------------------------------
    // Fixtures
    // ------------------------------------------------------------------
    const ids = {
      a: "11111111-1111-4111-8111-111111111111",
      b: "22222222-2222-4222-8222-222222222222",
      c: "33333333-3333-4333-8333-333333333333",
      d: "44444444-4444-4444-8444-444444444444",
      e: "55555555-5555-4555-8555-555555555555",
      f: "66666666-6666-4666-8666-666666666666",
      g: "77777777-7777-4777-8777-777777777777",
    };

    for (const [name, id] of Object.entries(ids)) {
      await admin.query("insert into auth.users (id, email) values ($1, $2)", [
        id,
        `${name}@duoland.test`,
      ]);
    }

    // profiles are created by the auth trigger
    const profileCount = await admin.query("select count(*)::int as c from public.profiles");
    record("signup trigger creates a profile row", profileCount.rows[0].c === Object.keys(ids).length);

    for (const name of Object.keys(ids)) {
      await admin.query("update public.profiles set username = $1 where id = $2", [
        `user_${name}`,
        ids[name],
      ]);
    }

    // ------------------------------------------------------------------
    // Session helpers
    // ------------------------------------------------------------------
    const connectAs = async (userId) => {
      const client = new Client(config);
      client.on("error", () => {});
      await client.connect();
      await client.query("set role authenticated");
      await client.query("select set_config('request.jwt.claims', $1, false)", [
        JSON.stringify({ sub: userId, role: "authenticated" }),
      ]);
      return client;
    };

    const a = await connectAs(ids.a);

    // ------------------------------------------------------------------
    // Space creation
    // ------------------------------------------------------------------
    const created = await a.query("select * from public.create_space()");
    const spaceId = created.rows[0].space_id;
    const inviteCode = created.rows[0].invite_code;

    record("owner can create a space", Boolean(spaceId) && created.rows[0].invite_code !== undefined);
    record("invite code has the documented format", /^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/.test(inviteCode), inviteCode);

    const createdAgain = await expectError(a.query("select * from public.create_space()"), "ALREADY_IN_SPACE");
    record("a user cannot create a second space", createdAgain);

    // Unauthenticated users cannot call privileged RPCs at all.
    const anon = new Client(config);
    anon.on("error", () => {});
    await anon.connect();
    await anon.query("set role anon");
    const anonRpc = await expectError(anon.query("select * from public.create_space()"));
    record("anon cannot execute create_space", anonRpc);
    await anon.end();

    // ------------------------------------------------------------------
    // Second member joins
    // ------------------------------------------------------------------
    const b = await connectAs(ids.b);
    const joined = await b.query("select public.join_space($1) as result", [inviteCode]);
    record(
      "second user joins with the invite code",
      joined.rows[0].result?.ok === true && joined.rows[0].result?.space_id === spaceId,
    );

    const members = await admin.query("select count(*)::int as c from public.space_members where space_id = $1", [spaceId]);
    record("space has exactly two members", members.rows[0].c === 2);

    const spaceRow = await admin.query("select member_count from public.spaces where id = $1", [spaceId]);
    record("member_count is maintained at 2", spaceRow.rows[0].member_count === 2);

    // Third user with the (already used) code.
    const c = await connectAs(ids.c);
    const thirdJoin = await c.query("select public.join_space($1) as result", [inviteCode]);
    record("third user cannot join with a used code", thirdJoin.rows[0].result?.error === "CODE_ALREADY_USED");

    // Third user cannot join by any other route either.
    const directInsert = await expectError(
      admin.query("insert into public.space_members (space_id, user_id, role) values ($1, $2, 'partner')", [spaceId, ids.c]),
      "SPACE_FULL",
    );
    record("database rejects a third membership row (SPACE_FULL)", directInsert);

    const clientInsert = await expectError(
      c.query("insert into public.space_members (space_id, user_id, role) values ($1, $2, 'partner')", [spaceId, ids.c]),
    );
    record("authenticated client cannot insert memberships directly", clientInsert);

    // A member of one space cannot join another.
    const outsiderCreate = await c.query("select * from public.create_space()");
    const otherJoin = await a.query("select public.join_space($1) as result", [outsiderCreate.rows[0].invite_code]);
    record("a user cannot join a second space", otherJoin.rows[0].result?.error === "ALREADY_IN_SPACE");

    // ------------------------------------------------------------------
    // RLS isolation
    // ------------------------------------------------------------------
    const sent = await a.query(
      "insert into public.messages (space_id, sender_id, body) values ($1, $2, $3) returning id",
      [spaceId, ids.a, "hello from A"],
    );
    record("member can send a message", Boolean(sent.rows[0]?.id));

    const bRead = await b.query("select body from public.messages where space_id = $1", [spaceId]);
    record("partner can read the message", bRead.rows.length === 1 && bRead.rows[0].body === "hello from A");

    const cRead = await c.query("select body from public.messages where space_id = $1", [spaceId]);
    record("user from another space reads zero messages", cRead.rows.length === 0);

    const cSpy = await expectError(
      c.query("insert into public.messages (space_id, sender_id, body) values ($1, $2, 'intrusion')", [spaceId, ids.c]),
    );
    record("user from another space cannot post into the space", cSpy);

    const impersonate = await expectError(
      b.query("insert into public.messages (space_id, sender_id, body) values ($1, $2, 'spoof')", [spaceId, ids.a]),
    );
    record("a member cannot spoof another sender_id", impersonate);

    const cProfiles = await c.query("select id from public.profiles where id = $1", [ids.a]);
    const bProfiles = await b.query("select id from public.profiles where id = $1", [ids.a]);
    record("partner can read the partner profile", bProfiles.rows.length === 1);
    record("outsider cannot read the partner profile", cProfiles.rows.length === 0);

    const cInvites = await c.query("select code from public.invitations where space_id = $1", [spaceId]);
    record("outsider cannot read invitations", cInvites.rows.length === 0);

    // ------------------------------------------------------------------
    // Receipts
    // ------------------------------------------------------------------
    const outsiderReceipt = await expectError(c.query("select public.mark_messages_read($1)", [spaceId]), "FORBIDDEN");
    record("outsider cannot mark messages read", outsiderReceipt);

    const delivered = await b.query("select public.mark_messages_delivered($1) as n", [spaceId]);
    record("partner marks the message delivered", delivered.rows[0].n === 1);

    const read = await b.query("select public.mark_messages_read($1) as n", [spaceId]);
    record("partner marks the message read", read.rows[0].n === 1);

    const senderView = await a.query("select read_at, delivered_at from public.messages where id = $1", [sent.rows[0].id]);
    record("sender sees delivered + read receipts", Boolean(senderView.rows[0].read_at && senderView.rows[0].delivered_at));

    const ownReceipt = await a.query("select public.mark_messages_read($1) as n", [spaceId]);
    record("sender cannot mark their own message as read", ownReceipt.rows[0].n === 0);

    // ------------------------------------------------------------------
    // Input validation at the database level
    // ------------------------------------------------------------------
    const empty = await expectError(
      a.query("insert into public.messages (space_id, sender_id, body) values ($1, $2, '   ')", [spaceId, ids.a]),
      "messages_shape",
    );
    record("whitespace-only message is rejected by the database", empty);

    const tooLong = await expectError(
      a.query("insert into public.messages (space_id, sender_id, body) values ($1, $2, $3)", [spaceId, ids.a, "x".repeat(4001)]),
      "messages_shape",
    );
    record("over-long message is rejected by the database", tooLong);

    const fakeReceipt = await expectError(
      a.query(
        "insert into public.messages (space_id, sender_id, body, read_at) values ($1, $2, 'sneaky', now())",
        [spaceId, ids.a],
      ),
    );
    record("client cannot pre-fill read receipts", fakeReceipt);

    // ------------------------------------------------------------------
    // Concurrent joins: exactly one winner, never three members
    // ------------------------------------------------------------------
    const d = await connectAs(ids.d);
    const dSpace = await d.query("select * from public.create_space()");
    const raceCode = dSpace.rows[0].invite_code;
    const raceSpace = dSpace.rows[0].space_id;

    const e = await connectAs(ids.e);
    const f = await connectAs(ids.f);
    const g = await connectAs(ids.g);

    const attempts = await Promise.allSettled([
      e.query("select public.join_space($1) as result", [raceCode]),
      f.query("select public.join_space($1) as result", [raceCode]),
      g.query("select public.join_space($1) as result", [raceCode]),
    ]);
    const successes = attempts.filter(
      (attempt) => attempt.status === "fulfilled" && attempt.value.rows[0].result?.ok === true,
    ).length;
    const failures = attempts
      .filter((attempt) => attempt.status === "fulfilled" && attempt.value.rows[0].result?.ok === false)
      .map((attempt) => String(attempt.value.rows[0].result.error));

    record("concurrent joins: exactly one succeeds", successes === 1, `successes=${successes}`);
    record(
      "concurrent joins: losers fail cleanly",
      failures.length === 2 && failures.every((message) => /CODE_ALREADY_USED|SPACE_FULL/.test(message)),
      failures.join(" | "),
    );

    const raceMembers = await admin.query("select count(*)::int as c from public.space_members where space_id = $1", [raceSpace]);
    const raceCount = await admin.query("select member_count from public.spaces where id = $1", [raceSpace]);
    record("concurrent joins: space holds exactly two members", raceMembers.rows[0].c === 2 && raceCount.rows[0].member_count === 2);

    // Invite rate limiting (backend enforced).
    const attemptUser = await connectAs(ids.a);
    let rateLimited = false;
    for (let i = 0; i < 12; i += 1) {
      const message = await attemptUser
        .query("select public.join_space($1)", ["AAAAA-BBBBB-CCCCC"])
        .then(() => "")
        .catch((error) => String(error.message));
      if (message.includes("TOO_MANY_ATTEMPTS")) {
        rateLimited = true;
        break;
      }
    }
    record("invite guessing is rate limited server side", rateLimited);

    // ------------------------------------------------------------------
    // Realtime channel authorization
    // ------------------------------------------------------------------
    await a.query("select set_config('duoland.realtime_topic', $1, false)", [`space:${spaceId}`]);
    const memberPresence = await a
      .query("insert into realtime.messages (topic, extension, event, payload) values ($1, 'presence', 'sync', '{}'::jsonb)", [
        `space:${spaceId}`,
      ])
      .then(() => true)
      .catch(() => false);
    record("member may publish presence on their space channel", memberPresence);

    await c.query("select set_config('duoland.realtime_topic', $1, false)", [`space:${spaceId}`]);
    const outsiderPresence = await c
      .query("insert into realtime.messages (topic, extension, event, payload) values ($1, 'presence', 'sync', '{}'::jsonb)", [
        `space:${spaceId}`,
      ])
      .then(() => true)
      .catch(() => false);
    record("outsider may not publish on the space channel", !outsiderPresence);

    // ------------------------------------------------------------------
    // Storage policies
    // ------------------------------------------------------------------
    await a.query("select set_config('duoland.realtime_topic', '', false)");
    const ownAvatar = await a
      .query("insert into storage.objects (bucket_id, name) values ('avatars', $1)", [`${ids.a}/avatar.png`])
      .then(() => true)
      .catch(() => false);
    record("user may upload into their own avatar folder", ownAvatar);

    const foreignAvatar = await a
      .query("insert into storage.objects (bucket_id, name) values ('avatars', $1)", [`${ids.b}/avatar.png`])
      .then(() => true)
      .catch(() => false);
    record("user may not upload into a foreign avatar folder", !foreignAvatar);

    // ------------------------------------------------------------------
    // Milestone 2: image messages, unread state, chat-images bucket
    // ------------------------------------------------------------------
    const imageId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const imagePath = `${spaceId}/${imageId}/photo.png`;
    const imageInsert = await a
      .query(
        `insert into public.messages
           (id, space_id, sender_id, body, kind, storage_path, attachment_name, attachment_mime, attachment_bytes)
         values ($1, $2, $3, '', 'image', $4, 'photo.png', 'image/png', 2048)
         returning id`,
        [imageId, spaceId, ids.a, imagePath],
      )
      .then((result) => result.rows[0]?.id)
      .catch(() => null);
    record("member can send an image message", imageInsert === imageId);

    const wrongIdPath = await expectError(
      a.query(
        `insert into public.messages
           (id, space_id, sender_id, body, kind, storage_path, attachment_name, attachment_mime, attachment_bytes)
         values (gen_random_uuid(), $1, $2, '', 'image', $3, 'x.png', 'image/png', 10)`,
        [spaceId, ids.a, `${spaceId}/bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb/x.png`],
      ),
      "messages_shape",
    );
    record("image path must belong to its own message id", wrongIdPath);

    const badMime = await expectError(
      a.query(
        `insert into public.messages
           (id, space_id, sender_id, body, kind, storage_path, attachment_name, attachment_mime, attachment_bytes)
         values (gen_random_uuid(), $1, $2, '', 'image', $3, 'x.svg', 'image/svg+xml', 10)`,
        [spaceId, ids.a, `${spaceId}/cccccccc-3333-4333-8333-cccccccccccc/x.svg`],
      ),
      "messages_shape",
    );
    record("image message rejects a non-allowed mime type", badMime);

    const textWithPath = await expectError(
      a.query(
        `insert into public.messages (space_id, sender_id, body, kind, storage_path)
         values ($1, $2, 'text with path', 'text', $3)`,
        [spaceId, ids.a, imagePath],
      ),
      "messages_shape",
    );
    record("text message cannot carry an attachment path", textWithPath);

    const unreadB = await b.query("select public.unread_count() as n");
    record("unread_count counts only the partner's unread messages", unreadB.rows[0].n === 1, `n=${unreadB.rows[0].n}`);

    const unreadA = await a.query("select public.unread_count() as n");
    record("unread_count never counts your own messages", unreadA.rows[0].n === 0);

    await b.query("select public.mark_messages_read($1)", [spaceId]);
    const unreadAfter = await b.query("select public.unread_count() as n");
    record("opening the conversation clears the unread count", unreadAfter.rows[0].n === 0);

    const bucket = await admin.query(
      "select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'chat-images'",
    );
    record(
      "chat-images bucket is private with a 10 MB limit and 4 image types",
      bucket.rows[0]?.public === false &&
        Number(bucket.rows[0]?.file_size_limit) === 10485760 &&
        bucket.rows[0]?.allowed_mime_types?.length === 4,
    );

    const ownImage = await a
      .query("insert into storage.objects (bucket_id, name) values ('chat-images', $1)", [imagePath])
      .then(() => true)
      .catch(() => false);
    record("member may upload an image into their space folder", ownImage);

    const foreignImage = await c
      .query("insert into storage.objects (bucket_id, name) values ('chat-images', $1)", [imagePath])
      .then(() => true)
      .catch(() => false);
    record("outsider may not upload into the space folder", !foreignImage);

    const partnerImageRead = await b.query(
      "select id from storage.objects where bucket_id = 'chat-images' and name = $1",
      [imagePath],
    );
    record("partner can read the space's images", partnerImageRead.rows.length === 1);

    const outsiderImageRead = await c.query(
      "select id from storage.objects where bucket_id = 'chat-images' and name = $1",
      [imagePath],
    );
    record("outsider cannot read the space's images", outsiderImageRead.rows.length === 0);

    const outsiderDelete = await c.query("delete from storage.objects where name = $1", [imagePath]);
    record("outsider cannot delete the space's images", outsiderDelete.rowCount === 0);

    // ------------------------------------------------------------------
    // Milestone 3: Our Room — config, furniture, notes, isolation
    // ------------------------------------------------------------------
    const roomInsert = await a.query(
      "insert into public.rooms (space_id, updated_by) values ($1, $2) returning wallpaper, floor, theme, time_of_day, decor",
      [spaceId, ids.a],
    );
    record("a member can open the room with defaults", roomInsert.rows[0]?.wallpaper === "aurora" && roomInsert.rows[0]?.theme === "violet");

    const duplicateRoom = await expectError(
      a.query("insert into public.rooms (space_id, updated_by) values ($1, $2)", [spaceId, ids.a]),
      "duplicate key",
    );
    record("one room per space is enforced", duplicateRoom);

    const outsiderRoomRead = await c.query("select space_id from public.rooms where space_id = $1", [spaceId]);
    record("outsider cannot read the room", outsiderRoomRead.rows.length === 0);

    const outsiderRoomWrite = await c.query("update public.rooms set wallpaper = 'blush' where space_id = $1", [spaceId]);
    record("outsider cannot change the room", outsiderRoomWrite.rowCount === 0);

    const spoofRoomWrite = await expectError(
      b.query("update public.rooms set wallpaper = 'linen', updated_by = $2 where space_id = $1", [spaceId, ids.a]),
      "row-level security",
    );
    record("a member cannot update the room as the other member", spoofRoomWrite);

    const partnerTheme = await b.query(
      "update public.rooms set theme = 'amber', updated_by = $2 where space_id = $1 returning theme",
      [spaceId, ids.b],
    );
    record("partner can change the same room", partnerTheme.rows[0]?.theme === "amber");

    const placed = await a.query(
      "insert into public.room_items (space_id, kind, x, y, rotation, created_by) values ($1, 'sofa', 0.5, 0.6, 0, $2) returning id",
      [spaceId, ids.a],
    );
    const itemId = placed.rows[0]?.id;
    record("a member can place furniture", Boolean(itemId));

    const badCoords = await expectError(
      a.query("insert into public.room_items (space_id, kind, x, y, created_by) values ($1, 'chair', 1.4, 0.5, $2)", [spaceId, ids.a]),
      "room_items_x_check",
    );
    record("coordinates outside the room are rejected", badCoords);

    const badRotation = await expectError(
      a.query("insert into public.room_items (space_id, kind, x, y, rotation, created_by) values ($1, 'chair', 0.4, 0.5, 45, $2)", [spaceId, ids.a]),
      "room_items_rotation_check",
    );
    record("unsupported rotations are rejected", badRotation);

    const badKind = await expectError(
      a.query("insert into public.room_items (space_id, kind, x, y, created_by) values ($1, 'piano', 0.4, 0.5, $2)", [spaceId, ids.a]),
      "room_items_kind_check",
    );
    record("objects outside the catalogue are rejected", badKind);

    const outsiderAdd = await expectError(
      c.query("insert into public.room_items (space_id, kind, x, y, created_by) values ($1, 'chair', 0.4, 0.5, $2)", [spaceId, ids.c]),
      "row-level security",
    );
    record("outsider cannot add furniture", outsiderAdd);

    const spoofItem = await expectError(
      b.query("insert into public.room_items (space_id, kind, x, y, created_by) values ($1, 'chair', 0.4, 0.5, $2)", [spaceId, ids.a]),
      "row-level security",
    );
    record("a member cannot place furniture as the other member", spoofItem);

    const outsiderMove = await c.query("update public.room_items set x = 0.2 where id = $1", [itemId]);
    record("outsider cannot move furniture", outsiderMove.rowCount === 0);

    const outsiderItemDelete = await c.query("delete from public.room_items where id = $1", [itemId]);
    record("outsider cannot remove furniture", outsiderItemDelete.rowCount === 0);

    const partnerMove = await b.query("update public.room_items set x = 0.62, y = 0.55 where id = $1 returning x, y", [itemId]);
    record(
      "partner can move the same object",
      Math.abs(partnerMove.rows[0].x - 0.62) < 0.0001 && Math.abs(partnerMove.rows[0].y - 0.55) < 0.0001,
    );

    const lampState = await a.query(
      "insert into public.room_items (space_id, kind, x, y, state, created_by) values ($1, 'lamp', 0.8, 0.5, '{\"on\": true}', $2) returning state",
      [spaceId, ids.a],
    );
    record("lamp state is stored with the object", lampState.rows[0]?.state?.on === true);

    const badState = await expectError(
      a.query("insert into public.room_items (space_id, kind, x, y, state, created_by) values ($1, 'lamp', 0.8, 0.5, '[]', $2)", [spaceId, ids.a]),
      "room_items_state_check",
    );
    record("object state must be an object", badState);

    const note = await a.query(
      "insert into public.room_notes (space_id, body, color, x, y, created_by) values ($1, 'tea at nine', 'rose', 0.3, 0.4, $2) returning id",
      [spaceId, ids.a],
    );
    const noteId = note.rows[0]?.id;
    record("a member can pin a note", Boolean(noteId));

    const emptyNote = await expectError(
      a.query("insert into public.room_notes (space_id, body, x, y, created_by) values ($1, '   ', 0.3, 0.4, $2)", [spaceId, ids.a]),
      "room_notes_body_check",
    );
    record("an empty note is rejected", emptyNote);

    const badNoteColor = await expectError(
      a.query("insert into public.room_notes (space_id, body, color, x, y, created_by) values ($1, 'hi', 'neon', 0.3, 0.4, $2)", [spaceId, ids.a]),
      "room_notes_color_check",
    );
    record("unknown note colours are rejected", badNoteColor);

    const outsiderNotes = await c.query("select id from public.room_notes where space_id = $1", [spaceId]);
    record("outsider cannot read sticky notes", outsiderNotes.rows.length === 0);

    const outsiderNoteWrite = await c.query("update public.room_notes set body = 'pwned' where id = $1", [noteId]);
    record("outsider cannot edit sticky notes", outsiderNoteWrite.rowCount === 0);

    const outsiderNoteAdd = await expectError(
      c.query("insert into public.room_notes (space_id, body, x, y, created_by) values ($1, 'intrusion', 0.5, 0.5, $2)", [spaceId, ids.c]),
      "row-level security",
    );
    record("outsider cannot pin a note", outsiderNoteAdd);

    const partnerNoteEdit = await b.query("update public.room_notes set body = 'tea at ten' where id = $1 returning body", [noteId]);
    record("partner can edit a note", partnerNoteEdit.rows[0]?.body === "tea at ten");

    const partnerNoteDelete = await b.query("delete from public.room_notes where id = $1", [noteId]);
    record("partner can remove a note", partnerNoteDelete.rowCount === 1);

    // ------------------------------------------------------------------
    // Our Room V2 — configuration, objects, notes, characters, isolation
    // ------------------------------------------------------------------
    const v2Config = await a.query(
      "insert into public.room_v2_configurations (space_id, updated_by) values ($1, $2) returning wallpaper, floor, lighting, revision",
      [spaceId, ids.a],
    );
    record(
      "V2: a member can open the room with defaults",
      v2Config.rows[0]?.wallpaper === "cream_paper" &&
        v2Config.rows[0]?.floor === "oak_plank" &&
        Number(v2Config.rows[0]?.revision) === 1,
    );

    const v2Duplicate = await expectError(
      a.query("insert into public.room_v2_configurations (space_id, updated_by) values ($1, $2)", [spaceId, ids.a]),
      "duplicate key",
    );
    record("V2: one configuration per space is enforced", v2Duplicate);

    const v2BadWallpaper = await expectError(
      a.query("update public.room_v2_configurations set wallpaper = 'neon', revision = 2 where space_id = $1", [spaceId]),
      "room_v2_configurations_wallpaper_check",
    );
    record("V2: unknown wallpapers are rejected", v2BadWallpaper);

    const v2PartnerUpdate = await b.query(
      "update public.room_v2_configurations set lighting = 'sunset', revision = 2, updated_by = $2 where space_id = $1 and revision = 1 returning lighting, revision",
      [spaceId, ids.b],
    );
    record(
      "V2: the partner can change the configuration and the revision advances",
      v2PartnerUpdate.rows[0]?.lighting === "sunset" && Number(v2PartnerUpdate.rows[0]?.revision) === 2,
    );

    const v2StaleConfig = await a.query(
      "update public.room_v2_configurations set lighting = 'morning', revision = 2, updated_by = $2 where space_id = $1 and revision = 1",
      [spaceId, ids.a],
    );
    record("V2: a configuration write with an old revision is rejected", v2StaleConfig.rowCount === 0);

    const v2Unadvanced = await expectError(
      a.query("update public.room_v2_configurations set lighting = 'morning' where space_id = $1", [spaceId]),
      "STALE_REVISION",
    );
    record("V2: an update that does not advance the revision raises STALE_REVISION", v2Unadvanced);

    const v2SpoofConfig = await expectError(
      b.query(
        "update public.room_v2_configurations set lighting = 'dawn', revision = 3, updated_by = $2 where space_id = $1 and revision = 2",
        [spaceId, ids.a],
      ),
      "row-level security",
    );
    record("V2: a member cannot change the configuration as the other member", v2SpoofConfig);

    const v2OutsiderConfig = await c.query("select space_id from public.room_v2_configurations where space_id = $1", [spaceId]);
    record("V2: an outsider cannot read the configuration", v2OutsiderConfig.rows.length === 0);

    const v2OutsiderConfigWrite = await c.query(
      "update public.room_v2_configurations set lighting = 'dawn', revision = 3 where space_id = $1",
      [spaceId],
    );
    record("V2: an outsider cannot change the configuration", v2OutsiderConfigWrite.rowCount === 0);

    const v2Object = await a.query(
      "insert into public.room_v2_objects (space_id, catalogue_id, layer, cell_x, cell_y, created_by, updated_by) values ($1, 'test_crate', 'floor', 4, 6, $2, $2) returning id, revision",
      [spaceId, ids.a],
    );
    const v2ObjectId = v2Object.rows[0]?.id;
    record("V2: a member can place an object", Boolean(v2ObjectId) && Number(v2Object.rows[0]?.revision) === 1);

    const v2BadCell = await expectError(
      a.query(
        "insert into public.room_v2_objects (space_id, catalogue_id, cell_x, cell_y, created_by, updated_by) values ($1, 'test_crate', 24, 5, $2, $2)",
        [spaceId, ids.a],
      ),
      "room_v2_objects_cell_x_check",
    );
    record("V2: a cell outside the 24x24 grid is rejected", v2BadCell);

    const v2BadCellY = await expectError(
      a.query(
        "insert into public.room_v2_objects (space_id, catalogue_id, cell_x, cell_y, created_by, updated_by) values ($1, 'test_crate', 5, -1, $2, $2)",
        [spaceId, ids.a],
      ),
      "room_v2_objects_cell_y_check",
    );
    record("V2: a negative cell is rejected", v2BadCellY);

    const v2BadRotation = await expectError(
      a.query(
        "insert into public.room_v2_objects (space_id, catalogue_id, cell_x, cell_y, rotation, created_by, updated_by) values ($1, 'test_crate', 5, 5, 45, $2, $2)",
        [spaceId, ids.a],
      ),
      "room_v2_objects_rotation_check",
    );
    record("V2: rotations other than 0/90/180/270 are rejected", v2BadRotation);

    const v2BadLayer = await expectError(
      a.query(
        "insert into public.room_v2_objects (space_id, catalogue_id, layer, cell_x, cell_y, created_by, updated_by) values ($1, 'test_crate', 'ceiling', 5, 5, $2, $2)",
        [spaceId, ids.a],
      ),
      "room_v2_objects_layer_check",
    );
    record("V2: unknown layers are rejected", v2BadLayer);

    const v2BadKey = await expectError(
      a.query(
        "insert into public.room_v2_objects (space_id, catalogue_id, cell_x, cell_y, created_by, updated_by) values ($1, 'Not A Key', 5, 5, $2, $2)",
        [spaceId, ids.a],
      ),
      "room_v2_objects_catalogue_id_check",
    );
    record("V2: sprite keys must be lowercase catalogue ids", v2BadKey);

    const v2SpoofObject = await expectError(
      b.query(
        "insert into public.room_v2_objects (space_id, catalogue_id, cell_x, cell_y, created_by, updated_by) values ($1, 'test_crate', 5, 5, $2, $2)",
        [spaceId, ids.a],
      ),
      "row-level security",
    );
    record("V2: a member cannot place an object as the other member", v2SpoofObject);

    const v2OutsiderObject = await expectError(
      c.query(
        "insert into public.room_v2_objects (space_id, catalogue_id, cell_x, cell_y, created_by, updated_by) values ($1, 'test_crate', 5, 5, $2, $2)",
        [spaceId, ids.c],
      ),
      "row-level security",
    );
    record("V2: an outsider cannot place an object", v2OutsiderObject);

    const v2Move = await b.query(
      "update public.room_v2_objects set cell_x = 7, cell_y = 8, revision = 2, updated_by = $2 where id = $1 and revision = 1 returning cell_x, cell_y, revision",
      [v2ObjectId, ids.b],
    );
    record(
      "V2: the partner can move the same object and the revision advances",
      Number(v2Move.rows[0]?.cell_x) === 7 && Number(v2Move.rows[0]?.revision) === 2,
    );

    const v2StaleMove = await a.query(
      "update public.room_v2_objects set cell_x = 1, revision = 2, updated_by = $2 where id = $1 and revision = 1",
      [v2ObjectId, ids.a],
    );
    record("V2: an object move with an old revision is rejected", v2StaleMove.rowCount === 0);

    const v2OutsiderObjectRead = await c.query("select id from public.room_v2_objects where space_id = $1", [spaceId]);
    record("V2: an outsider cannot read objects", v2OutsiderObjectRead.rows.length === 0);

    const v2OutsiderMove = await c.query("update public.room_v2_objects set cell_x = 0 where id = $1", [v2ObjectId]);
    record("V2: an outsider cannot move an object", v2OutsiderMove.rowCount === 0);

    const v2OutsiderDelete = await c.query("delete from public.room_v2_objects where id = $1", [v2ObjectId]);
    record("V2: an outsider cannot delete an object", v2OutsiderDelete.rowCount === 0);

    const v2Note = await a.query(
      "insert into public.room_v2_notes (space_id, body, color, face, cell_x, cell_y, created_by, updated_by) values ($1, 'water the fern', 'mint', 'wall', 3, 2, $2, $2) returning id, revision",
      [spaceId, ids.a],
    );
    record("V2: a member can pin a note", Boolean(v2Note.rows[0]?.id));

    const v2EmptyNote = await expectError(
      a.query(
        "insert into public.room_v2_notes (space_id, body, cell_x, cell_y, created_by, updated_by) values ($1, '   ', 3, 3, $2, $2)",
        [spaceId, ids.a],
      ),
      "room_v2_notes_body_check",
    );
    record("V2: an empty or untrimmed note is rejected", v2EmptyNote);

    const v2OutsiderNotes = await c.query("select id from public.room_v2_notes where space_id = $1", [spaceId]);
    record("V2: an outsider cannot read notes", v2OutsiderNotes.rows.length === 0);

    const v2PartnerNote = await b.query(
      "update public.room_v2_notes set body = 'water the fern twice', revision = 2, updated_by = $2 where id = $1 and revision = 1 returning body",
      [v2Note.rows[0].id, ids.b],
    );
    record("V2: the partner can edit a note", v2PartnerNote.rows[0]?.body === "water the fern twice");

    const v2Character = await a.query(
      "insert into public.room_v2_character_states (space_id, user_id, sprite_key) values ($1, $2, 'resident_default') returning revision",
      [spaceId, ids.a],
    );
    record("V2: a member can store their own character", Number(v2Character.rows[0]?.revision) === 1);

    const v2ForeignCharacter = await expectError(
      a.query(
        "insert into public.room_v2_character_states (space_id, user_id) values ($1, $2)",
        [spaceId, ids.b],
      ),
      "row-level security",
    );
    record("V2: a member cannot create a character for the other member", v2ForeignCharacter);

    const v2OutsiderCharacter = await c.query("select user_id from public.room_v2_character_states where space_id = $1", [spaceId]);
    record("V2: an outsider cannot read characters", v2OutsiderCharacter.rows.length === 0);

    const v2OwnCharacter = await a.query(
      "update public.room_v2_character_states set facing = 's', pose = 'sit', revision = 2 where space_id = $1 and user_id = $2 and revision = 1 returning pose",
      [spaceId, ids.a],
    );
    record("V2: a member can update their own character", v2OwnCharacter.rows[0]?.pose === "sit");

    await a.query("select set_config('duoland.realtime_topic', $1, false)", [`room-v2:${spaceId}`]);
    const v2Channel = await a
      .query("insert into realtime.messages (topic, extension, event, payload) values ($1, 'presence', 'sync', '{}'::jsonb)", [
        `room-v2:${spaceId}`,
      ])
      .then(() => true)
      .catch(() => false);
    record("V2: a member may publish on the room-v2 channel", v2Channel);

    await c.query("select set_config('duoland.realtime_topic', $1, false)", [`room-v2:${spaceId}`]);
    const v2OutsideChannel = await c
      .query("insert into realtime.messages (topic, extension, event, payload) values ($1, 'presence', 'sync', '{}'::jsonb)", [
        `room-v2:${spaceId}`,
      ])
      .then(() => true)
      .catch(() => false);
    record("V2: an outsider may not publish on the room-v2 channel", !v2OutsideChannel);
    await c.query("select set_config('duoland.realtime_topic', '', false)");

    await a.end();
    await b.end();
    await c.end();
    await d.end();
    await e.end();
    await f.end();
    await g.end();
    await attemptUser.end();

    const failed = results.filter((result) => !result.ok);
    console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
    if (failed.length > 0) process.exitCode = 1;
  } finally {
    await admin.end();
    await pg.stop();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
