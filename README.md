# DUOLAND

A private digital world built for **exactly two people**. This repository contains
**Milestones 1, 2 and 3**: authentication, the two-person connection system, a real-time
private chat with private image sharing, emoji, unread / browser notifications, and
**Our Room** — one shared, live, customisable 2D room with furniture, sticky notes and
both avatars present.

---

## 1. What is in Milestone 1

| Area | Included |
| --- | --- |
| Auth | Email + password sign up, sign in, sign out, password reset, persistent sessions (cookie based), server-side protected routes |
| Profile | Username (case-insensitive unique), profile picture (private storage bucket, signed URLs) |
| Connection | Create a space → single-use invite code + invite link → second member joins → sealed. Impossible to add a third member, enforced in Postgres |
| Chat | Real-time text messages, timestamps, sender identity, stored history, delivered/read receipts, online presence, typing indicators, "load earlier messages" |
| Images (M2) | Private `chat-images` bucket, JPG/PNG/WebP/GIF up to 10 MB, picker + drag-and-drop + paste, preview before send, real upload progress, cancel, in-bubble rendering, full-screen viewer, download, signed URLs only |
| Emoji (M2) | Category picker with search and recently used, inserted into normal messages, no dependency |
| Notifications (M2) | Unread count badge in the nav and tab title, live via Realtime, cleared when the conversation opens, optional browser notification for background tabs (permission asked only from Settings) |
| Screens | Landing, Login, Register, Forgot/Reset password, Initial setup (identity → create/join), Dashboard, Private chat, Profile/Settings, invite link landing |
| Room (M3) | One shared room per space: 5 wallpapers, 4 floors, 4 light themes, day/night, 5 decorations, 4 presets, 12 furniture pieces with place / drag / rotate / flip / remove, sticky notes with 4 colours, avatar presence and live position, lamp / screen / shelf / picture interactions |
| Placeholders | **Our Pet**, **Memories** — navigable, clearly marked "coming soon", deliberately without any fake functionality |

Not included on purpose: voice/video, message editing/deletion, leaving a space, games,
rooms or pets. There is no push service: browser notifications only arrive while a DUOLAND
tab is open (see section 11).

---

## 2. Stack

- **Next.js 16.5** (App Router, Turbopack) + **React 19** + **TypeScript**
- **Tailwind CSS v4**
- **Supabase**: Postgres, Auth, Realtime, Storage
- **Framer Motion** for entrance/transition animation
- **Zustand** for one scoped store per open conversation (messages, typing, presence)
- **Zod** for input validation shared by forms and server actions

No service-role key is used anywhere in the application, and there is no separate
backend server: authorisation lives in the database (RLS + `SECURITY DEFINER` functions)
and in Next.js server actions.

---

## 3. Quick start

```bash
npm install
cp .env.example .env.local     # fill in the two Supabase values
npm run dev                    # http://localhost:3000
```

The app is fully wired but needs a Supabase project before anything can be saved.
Without `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` every private route
blocks and the UI shows a setup card instead of pretending to work.

---

## 4. Supabase setup

### 4.1 Create the project

1. Create a project at [supabase.com](https://supabase.com) (any region, free tier is fine).
2. Copy from **Project Settings → API**:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon / public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Never put the `service_role` key in this app or in a `NEXT_PUBLIC_*` variable.

### 4.2 Apply the migrations

The schema lives in `supabase/migrations/` and must be applied **in filename order**:

1. `..._duoland_core.sql` — tables, constraints, triggers, RLS, RPCs, realtime publication
2. `..._duoland_storage.sql` — private `avatars` bucket + storage policies
3. `..._duoland_realtime.sql` — Realtime authorisation for private `space:<uuid>` channels
4. `..._duoland_media.sql` — image message columns, private `chat-images` bucket + policies,
   unread counter, `inbox:<uuid>` Realtime authorisation

**Option A — Supabase CLI (recommended)**

```bash
npm i -g supabase
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```

**Option B — SQL editor**

Open **SQL Editor**, paste each migration file in order and run it. Each file is
idempotent-safe to re-run except the `create policy` statements (drop the policy first if
you re-run a file).

### 4.3 Auth settings (Dashboard → Authentication)

- **Providers → Email**: enabled (email + password).
- **Confirm email**: your choice.
  - Enabled: after sign-up the user sees "confirm your email"; the confirmation link
    returns to `/auth/callback` and continues to `/setup`.
  - Disabled: sign-up lands directly in `/setup`.
- **URL configuration**:
  - **Site URL**: `http://localhost:3000` locally, your production URL on Vercel.
  - **Redirect URLs**: add `http://localhost:3000/auth/callback` and
    `https://<your-domain>/auth/callback`, plus `http://localhost:3000/reset-password`
    (the reset flow returns through `/auth/callback?next=/reset-password`).
- Password recovery uses Supabase's built-in e-mail; no extra SMTP is required for
  development (Supabase's default sender is rate limited — configure custom SMTP for
  production reliability).

### 4.4 Storage

Migration 2 creates a **private** `avatars` bucket (2 MB limit; PNG/JPEG/WebP) and limits
each object to `<user-uuid>/…`.

- Avatars are read through short-lived signed URLs generated on the server, so only you
  and your one partner can see them.
- If the bucket already existed, verify it is **private** and re-run the policy block.

Migration 4 creates the **private** `chat-images` bucket: 10 MB limit and only
`image/jpeg`, `image/png`, `image/webp`, `image/gif`. Object paths are
`<space-uuid>/<message-uuid>/<file>`, and the policies only allow the two members of that
space to read, upload or delete. The bucket is created by SQL, so no dashboard click is
needed — but the migration must be applied before image sending works.

### 4.5 Realtime

- `public.messages` is added to the `supabase_realtime` publication by migration 1.
- Presence and typing indicators use a **private** channel named `space:<space-uuid>`,
  authorised by the policies in migration 3 (only the two members may join).
- In **Realtime → Settings**, "Allow public access" affects only non-private channels;
  the app always subscribes with `private: true`, so the policies above are what matter.
- If Realtime is disabled for your project, enable it in **Realtime → Settings**.

### 4.6 Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Public anon key (RLS enforced) |
| `NEXT_PUBLIC_SITE_URL` | no | Public origin for auth e-mail links (defaults to the request host) |
| `NEXT_PUBLIC_MAX_IMAGE_MB` | no | Client-side image size limit in MB (default 10; keep it equal to the bucket limit) |

---

## 5. Data model

```
auth.users (Supabase)
   │ 1:1 trigger
profiles ─ id, username (unique, case-insensitive), avatar_path, timestamps
   │
space_members ─ (space_id, user_id) PK, UNIQUE(user_id), role: owner | partner
   │            ↑ one exclusive space per user
spaces ─ id, created_by, member_count (CHECK 0..2), created_at
   │
invitations ─ one open invite per space, code (unique, 75-bit entropy), 14-day expiry
   │
messages ─ id, seq (stable ordering), space_id, sender_id, body, created_at,
           delivered_at, read_at,
           kind ('text' | 'image'), storage_path, attachment_name,
           attachment_mime, attachment_bytes
invitation_attempts ─ backend rate-limit log (no client grants at all)

rooms ─ space_id PK (one room per space), wallpaper, floor, theme, time_of_day,
        decor, updated_at, updated_by
   │
room_items ─ id, space_id, kind, variant, x/y (0..1), z, rotation (0/90/180/270),
             flip, state ({on: true} for a lamp or a screen), created_by, timestamps
   │
room_notes ─ id, space_id, body (1..280), color, x/y (0..1), created_by, timestamps
```

Indexes cover `space_members(space_id)`, `messages(space_id, seq desc)`,
`messages(sender_id)`, `invitations(space_id)`, `room_items(space_id, y, x)`,
`room_notes(space_id, created_at)` and the unique constraints above. Avatar positions are
deliberately **not** stored: they are ephemeral Realtime broadcast payloads.

---

## 6. How the two-person rule is enforced

The UI never decides membership. Three independent database mechanisms must all agree:

1. **`UNIQUE (user_id)` on `space_members`** — a user can never be in two spaces.
2. **`BEFORE INSERT` trigger `enforce_space_capacity`** — takes `SELECT … FOR UPDATE` on the
   parent `spaces` row, counts current members and raises `SPACE_FULL` when two already
   exist. The row lock serialises concurrent joins: the second transaction waits, then sees
   the committed member and is rejected. `spaces.member_count` also has
   `CHECK (member_count BETWEEN 0 AND 2)` as a last line of defence.
3. **Invitations are single use** — `join_space` locks the invite row (`FOR UPDATE`) and
   marks it used; a unique partial index allows only one open invite per space.

Memberships and invitations have **no client INSERT/UPDATE/DELETE grants**. They are only
written by `SECURITY DEFINER` functions: `create_space()`, `join_space(code)`,
`rotate_invite()`.

Invite codes are generated in Postgres from `gen_random_bytes` (15 characters from a
32-character alphabet ≈ 75 bits, no modulo bias, no ambiguous characters). Guessing is also
rate limited **server side**: `join_space` counts recorded attempts per user and raises
`TOO_MANY_ATTEMPTS` after 8 in 10 minutes; failures are returned (not raised) so the attempt
row survives and the limiter actually counts.

---

## 7. Security model

- **RLS on every table.** Nothing is readable by default; `anon` has no grants at all.
- **Profiles**: readable only by yourself and your partner (`shares_space`).
- **Spaces / members / invitations**: readable only by members of that space.
- **Messages**: readable and insertable only by the two members of that space, and
  `sender_id = auth.uid()` is required, so a member cannot impersonate the other.
  Receipts (`delivered_at`, `read_at`) can never be set by a client on insert.
- **Receipts** are written only through `mark_messages_delivered` /
  `mark_messages_read`, which re-check membership server side and only ever touch messages
  sent by the *other* member.
- **RLS helper functions** are `SECURITY DEFINER` with a pinned `search_path`, and execute is
  granted to `authenticated` only (policies evaluate them as the caller).
- **Storage**: private buckets; avatar paths are `<user-uuid>/…`, chat image paths are
  `<space-uuid>/<message-uuid>/<file>`. Read access is restricted to the owner and their
  partner (avatars) or to the two members of that space (chat images). Uploads are
  restricted to your own folder / your own space. Chat images are never public: the UI
  renders 15-minute signed URLs and re-signs on demand.
- **Image messages**: the object path is bound to the row by a `CHECK` constraint
  (`storage_path like space_id || '/' || id || '/%'`), so a forged insert cannot point at
  another space's object. The bucket itself enforces the mime list and the 10 MB limit.
- **Realtime**: private channels; the `realtime.messages` policies only authorise
  `space:<uuid>` topics for that space's two members, so an outsider cannot subscribe to
  someone else's presence or typing events.
- **App layer**: every private page calls `requireAuth()` / `requireSpace()`
  (`supabase.auth.getUser()`, never the cookie contents alone), and every server action
  re-checks membership before touching data. `proxy.ts` refreshes the session and redirects
  unauthenticated visitors as a first line of defence, not as the only one.
- **Input**: Zod validates e-mail, password, username and invite codes; message bodies are
  trimmed and length-checked in both the action and a `CHECK` constraint.
- Hiding a UI element is never used as security anywhere.

---

## 8. Project structure

```
app/
  (auth)/            login, register, forgot/reset password + server actions
  (app)/             authenticated shell: dashboard, chat, profile, placeholders
  auth/callback/     Supabase redirect handler (PKCE code + token_hash OTP)
  join/[code]/       invite-link landing (sign in / register / accept)
  setup/             identity step → create or join
  chat/actions.ts    send message, load older messages (membership-checked)
  room/actions.ts    room config, furniture and note mutations (validated)
  globals.css        design tokens, glass surfaces, aurora animation
components/
  ui/                button, field primitives, avatar
  auth/              auth forms
  setup/             create/join/invite panels
  chat/              chat room, message bubbles, emoji picker, image bubble + viewer
  room/              room stage, SVG furniture art, customization panels, overlays
  layout/            responsive app shell (desktop nav + mobile tab bar)
  profile/           identity form, notification settings
lib/
  supabase/          browser, server and session-refresh clients
  auth.ts            server auth + space context (members, partner, invite)
  chat.ts            message queries
  room.ts            room catalogue, theme tokens, bounds, loader
  validation.ts      Zod schemas + safe redirect helper
  types.ts           domain types mirroring the SQL schema
store/chat.ts        Zustand store per conversation
store/inbox.ts       unread count for the nav badge
supabase/migrations/ schema, RLS, storage and realtime policies
scripts/verify-db.cjs database verification harness
proxy.ts             Next.js 16 request proxy (session refresh + route gate)
```

---

## 9. Verifying

### 9.1 Database rules (runs against real Postgres)

```bash
npm i -D pg embedded-postgres
npm run verify:db
```

This boots a throwaway PostgreSQL cluster, recreates the parts of the Supabase environment
the migrations depend on (`auth.uid()`, `storage`, `realtime`), applies all migrations and
runs 74 checks: signup trigger, space creation, second join, refusal of a third member,
one-space-per-user, RLS isolation between spaces, sender spoofing, receipts, message
validation, **three simultaneous joins resolving to exactly one winner**, invite rate
limiting, Realtime channel authorisation, storage folder isolation, the Milestone 2
rules (image path binding, mime rejection, unread counting, bucket limits,
`chat-images` read/write/delete isolation) and the Milestone 3 rules: one room per space,
room-config isolation, coordinate and rotation CHECKs, catalogue CHECK, furniture and note
isolation, lamp state shape, and note validation.

It is a development-only tool: `pg` and `embedded-postgres` are intentionally not project
dependencies.

### 9.2 Manual end-to-end checklist (needs real Supabase keys)

Use two browsers (or one normal + one private window):

1. Register user A → choose username → **Create our world** → copy invite code/link.
2. Register user B in the second browser → choose username → join with the code.
3. A opens **Chat**; B opens **Chat**. Send messages both ways: they appear without refresh,
   with sender names, timestamps and read receipts.
4. Typing in one window shows "… is typing" in the other; online presence shows green.
5. Refresh both windows: history is still there; "Load earlier messages" appears after 40.
6. Register user C and try the used code → refused. Try any other route (direct API call,
   `/chat`) → no messages, redirect/empty.
7. Signed out, open `/dashboard` or `/chat` directly → redirected to `/login`.
8. Password reset from `/forgot-password` → e-mail link → new password → signed in.
9. Resize to mobile width: bottom tab bar, chat composer and bubbles remain usable.

Milestone 2 additions:

10. Attach a photo (button, drag-and-drop or paste) → preview appears → Send → progress bar
    runs → the image renders in the bubble → click it for the viewer → Download saves it.
11. Send a `.txt` file and an image over 10 MB: both are refused with a clear message.
12. Open the emoji picker: search "heart", pick one, send. It appears in the message and in
    the partner's window; the emoji is now in "Recent".
13. With the partner's tab on `/dashboard`, send a message: the nav badge and the tab title
    show the count. Open `/chat`: both clear.
14. In Settings, turn on notifications (the browser asks once). Put the tab in the
    background and send from the other account: a desktop notification appears; clicking
    it focuses DUOLAND and opens the chat.

Milestone 3 additions:

15. Both accounts open **Our Room**. Both see the same layout; the presence line names the
    other person, and both avatars stand in the room.
16. Press **Decorate** → **Look** → change wallpaper, floor, light, day/night, decoration,
    and a preset. Each change appears in the other window without a refresh and says
    "Saving…" then "Saved".
17. **Furniture** → pick a piece → click the room to place it. Drag it; rotate and flip it;
    then remove it. Each step is mirrored in the other window. Objects cannot leave the
    room, and the placement cancels with **Cancel** or Escape.
18. **Notes** → write a note, pick a colour, **Stick it**. Drag it in edit mode. Open it and
    edit or remove it. The other member sees every change and cannot edit your note.
19. Click the lamp (view mode) → it lights up for both. Click the computer → the screen
    panel opens and the monitor turns on. Click the bookshelf, a picture, the bed and the
    sofa for their small responses. Click the floor to walk your avatar; the other member
    sees it move.
20. Reload both windows: the room is exactly as you left it. Stop the network for a few
    seconds and resume: the room resubscribes and refetches; the header returns to "In sync".
21. Register a third account and try to open `/room`, read `rooms`/`room_items`/`room_notes`
    or write to them → redirected to `/setup`, empty results, denied writes.
22. Resize to 390 px: the room scales, the tools become a scrollable panel under the canvas,
    the modal sheets sit above the tab bar, and nothing scrolls sideways.

---

## 10. Deploying (Vercel)

1. Push the repository and import it in Vercel (framework preset: Next.js, no build changes).
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (and optionally
   `NEXT_PUBLIC_SITE_URL`) to the project's environment variables.
3. Add the production `/auth/callback` URL to Supabase **Authentication → URL configuration**.
4. Deploy. No `vercel.json`, cron jobs or serverless functions are required — Supabase is
   the backend.

---

## 11. Known boundaries and owner decisions

- **Not visually verified without credentials.** The authenticated screens require a
  working Supabase project; see section 9.2 for the checklist to run once keys are added.
- **E-mail delivery**: Supabase's built-in SMTP is rate limited; add custom SMTP for
  production password resets.
- **Space lifetime**: nobody can leave or delete a space in Milestone 1, and the world name
  is fixed as "DUOLAND". Both are later-milestone decisions.
- **Invite expiry** is 14 days, with a "Generate a new code" action for the owner.
- **`invitation_attempts`** grows over time; a periodic cleanup job (e.g. delete rows older
  than 30 days) is advisable once live.
- **Message retention**: messages are kept forever; there is no delete/edit UI by design.
- **Browser notifications are page-scoped.** They are created with the `Notification` API
  from an open DUOLAND tab, so they arrive only while the tab exists (visible or in the
  background). There is no service worker and no push service, so nothing arrives when the
  tab is closed. Adding that would need a service worker plus a push provider.
- **Notification permission** is requested only when the switch in Settings is turned on.
  After a decline the app never asks again; the switch explains that the browser blocked it.
- **Image limits** are 10 MB and JPG/PNG/WebP/GIF. Both are enforced in the browser, in the
  server action and by the bucket. Raising them means changing the bucket (migration) and
  `NEXT_PUBLIC_MAX_IMAGE_MB` together.
- **Unread state** is derived from `messages.read_at`; there is no separate notifications
  table, so a notification can never be duplicated or orphaned.
- **Orphan objects**: cancelling an upload removes the object; if a browser dies mid-upload
  an unreferenced object can remain in `chat-images`. It is unreadable to anyone outside the
  space and can be cleaned with a periodic job.
- **Our Room is 2D with CSS and SVG art.** There is no 3D engine, no image assets and no
  gameplay: it is a room to decorate and look at.
- **Avatar positions are ephemeral** (Realtime broadcast). They are not written to Postgres,
  so they never cost a row write and reset when a page reloads — by design.
- **Simultaneous edits**: every write is per object and per field (a move sends only `x`/`y`,
  a lamp toggle only `state`), so one person can never revert another person's newer change
  to a different field. Two people dragging the same object resolve as last-write-wins for
  that one object, which is the documented compromise.
- **The room has no undo and no per-object ownership** except notes: any member may move or
  remove furniture, notes can only be edited by their creator in the UI (the database allows
  either member, because the room belongs to both).
- **`rooms` is created on first visit** by whichever member opens `/room` first; the starter
  layout is seeded with that insert.

---

## 12. Milestone 2 completion report

### What was added

| Area | Change |
| --- | --- |
| Image messages | `messages.kind` (`text` / `image`) plus `storage_path`, `attachment_name`, `attachment_mime`, `attachment_bytes`. No bytes in the table. |
| Private media | New private `chat-images` bucket (10 MB, JPG/PNG/WebP/GIF) with member-only read/upload/delete policies and paths `<space>/<message>/<file>`. |
| Upload UX | Attach button, drag-and-drop on the conversation, paste from clipboard, preview with size, real progress bar, cancel, retry after an error, clear messages. |
| Image rendering | In-bubble image with a loading skeleton, signed URLs (15 min), full-screen viewer, download, per-image retry. |
| Emoji | Category picker (Love, Faces, Cute, Nature, Food, Symbols) with search and recently used, rendered in a portal so it is never clipped, no dependency. |
| Unread | `unread_count()` SQL function, badge in the desktop nav and mobile tab bar, `(n)` in the tab title, live via a private `inbox:<space>` channel, cleared when the chat opens. |
| Browser notifications | Settings switch, permission requested only on that click, one notification per message while the tab is hidden, click focuses the app and opens the chat. |
| Database | Migration 4: columns, `messages_kind` / `messages_shape` constraints, unique `storage_path`, partial unread index, `unread_count()`, bucket + policies, `inbox:` Realtime policy. |

### Files

New: `supabase/migrations/20261209120000_duoland_media.sql`, `lib/images.ts`, `lib/upload.ts`,
`lib/notifications.ts`, `lib/emoji.ts`, `lib/signed-images.ts`, `store/inbox.ts`,
`components/chat/emoji-picker.tsx`, `components/chat/image-message.tsx`,
`components/chat/image-viewer.tsx`, `components/notifications/inbox-listener.tsx`,
`components/profile/notification-settings.tsx`.

Changed: `app/chat/actions.ts` (image message action), `components/chat/chat-room.tsx`,
`components/chat/message-bubble.tsx`, `components/layout/app-shell.tsx`,
`app/(app)/layout.tsx`, `app/(app)/profile/page.tsx`, `lib/chat.ts`, `lib/types.ts`,
`scripts/verify-db.cjs`, `.env.example`, this README.

### Environment

No new required variables. `NEXT_PUBLIC_MAX_IMAGE_MB` is optional (default 10) and must match
the bucket limit. No service-role key is used anywhere.

### Test results

- `npm run verify:db`: **49/49** checks pass, including the new image-path, mime, unread and
  `chat-images` isolation checks.
- `npx tsc --noEmit`, `npx eslint`, `npm run build`: clean.
- Live Supabase project, two real accounts plus a third outsider, all created and deleted
  afterwards (0 users, 0 messages, 0 spaces, 0 objects left):
  - text message A → B in realtime: pass
  - image A → B: preview, progress bar, upload, bubble render (1440 px, 611,897 bytes), viewer,
    download link with the file name: pass
  - B fetches the signed URL: 200, `image/png`, 611,897 bytes: pass
  - outsider C: image list 0 objects, signing refused, `messages` returns `[]`, direct object
    GET denied, `/chat` redirects to `/setup`, used invite code refused: pass
  - bad file type and 12 MB file refused with clear messages: pass
  - upload cancel at 4 %: "Upload cancelled", no message row, preview kept: pass
  - emoji search (16 results for "heart"), pick, send, visible to the partner: pass
  - unread badge `1` and title `(1) Dashboard · DUOLAND`, cleared on opening the chat: pass
  - notification created only while the tab is hidden, with the partner name and message text;
    none while visible: pass (Notification API stubbed in the test browser)
  - responsive check at 1280×820 and 390×844: screenshots in `artifacts/chat-*-m2.png`

### Not verified / limits

- The OS-level notification banner was not observed: the test browser stubs the
  `Notification` API. The app-side path (permission, preference, hidden-tab check, one
  notification per message, click handler) is verified.
- Drag-and-drop and paste were implemented but only the file-input path was exercised in the
  automated run.
- No push when the tab is closed (see section 11).

---

## 13. Milestone 3 completion report — "Our Room"

### What was added

| Area | Change |
| --- | --- |
| Shared room | One row per space in `rooms` (`space_id` is the primary key). Both members always land in the same room, seeded with a small starting layout on first visit. |
| Look | 5 wallpapers, 4 floors, 4 light themes, day/night atmosphere, 5 decorations and 4 presets ("Midnight Cocoon", "Golden Hour", "Quiet Garden", "Rosewater"). Wall, floor and light are CSS gradients; decoration and furniture are inline SVG. No image assets, nothing to lazy-load. |
| Furniture | 12 objects (bed, sofa, chair, table, desk, bookshelf, lamp, plant, rug, wall art, picture, computer), each with a variant. Place, drag, rotate (where sensible), flip and remove. Objects are clamped to their zone on the client and again in the server action, and the database holds the CHECK constraints. |
| Placement | Normalised coordinates (`x`, `y` in 0..1, `z` for layering) so a phone and a laptop show the same layout. One anchor per group (floor / wall / rug) and a depth scale so nearer pieces are larger. |
| Synchronisation | Realtime Postgres Changes on `rooms`, `room_items` and `room_notes` (RLS filters every payload). Writes are per object and per field. Save state chip ("Saving…", "Saved", "Not saved"), error banner with **Retry** that repeats the failed change, refetch after a reconnect, no polling. |
| Sticky notes | Create, read, edit, delete; 4 colours; positioned in the room; drag to move; author and date shown; only the creator can edit or remove one in the UI. |
| Presence | The `space:<id>` channel from M1/M2 is reused: presence for online state and a `broadcast` for avatar position. Each avatar has a name tag, an online dot and a slow idle animation. |
| Interaction | Lamp on/off (persisted in `room_items.state`), computer screen panel with live room stats (persisted on/off), bookshelf panel, picture viewer, small heart/zzz animation on bed and sofa, and click-to-walk avatars. |
| UI | **Our Room** is now functional in the nav and on the dashboard. View mode hides all tools; edit mode is a single panel with Furniture / Look / Notes tabs plus a selection toolbar. |
| Database | Migration 5: `rooms`, `room_items`, `room_notes`, `updated_at` triggers, full RLS (member-only), column-level grants, CHECK constraints for every coordinate, rotation, kind, colour, state shape and note length, indexes and Realtime publication with `replica identity full`. |

### Files

New: `supabase/migrations/20261209150000_duoland_room.sql`, `lib/room.ts`,
`app/room/actions.ts`, `components/room/room-experience.tsx`,
`components/room/room-stage.tsx`, `components/room/furniture-art.tsx`,
`components/room/room-panels.tsx`, `components/room/room-overlays.tsx`,
`scripts/apply-migration.cjs`.

Changed: `app/(app)/room/page.tsx`, `app/(app)/dashboard/page.tsx`,
`components/layout/app-shell.tsx`, `lib/types.ts`, `app/globals.css`,
`scripts/verify-db.cjs`, this README. Screenshots: `artifacts/room-desktop-m3.png`,
`artifacts/room-mobile-m3.png`.

### Environment

No new variables and no new dependencies. The two existing Supabase values are enough.
No service-role key was added anywhere.

### Test results

- `npm run verify:db`: **74/74** checks pass (49 from M1/M2 + 25 new room checks, all against
  a real PostgreSQL cluster with the Supabase stubs).
- `npx tsc --noEmit`, `npx eslint .`, `npm run build`: clean.
- Live Supabase project, two real accounts (`m3a_moon`, `m3b_harbor`) plus a third outsider,
  all deleted afterwards:
  - same room for both, both avatars visible, presence line names the other person: pass
  - changing wallpaper (Aurora → Starry) and light on A appeared in B's window without a
    refresh: pass
  - dragging the bookshelf on A moved it in B's window (`53.03 %, 44 %`) and stayed after a
    reload of both windows: pass
  - adding a plant, removing it again: pass; the room returned to 10 pieces
  - sticky note created by A appeared on B instantly with `@m3a_moon`; B created, edited and
    deleted a note, and could open A's note read-only: pass
  - lamp toggle: B and A saw the light, and the state survived a reload (stored in
    `room_items.state`): pass
  - computer screen, bookshelf and picture panels opened from the room: pass
  - avatar walk broadcast: A moved to `85.9 % / 89.8 %`, B saw the name tag move: pass
  - chat still works after M3 (message sent and rendered): pass
  - outsider: `rooms`, `room_items`, `room_notes` all return `[]`; update/delete affect 0
    rows; inserts are refused by RLS; the room and its 10 objects were unchanged after the
    attempts: pass (14/14 database-level checks)
  - responsive check at 1280×900 and 390×844, no horizontal overflow: pass
- Live database left empty afterwards: 0 users, 0 spaces, 0 messages, 0 notes, 0 room items,
  0 storage objects.

### Deployed

Pushed to `main` (feature commit `b1294a7`). Vercel built it and
`https://duoland.vercel.app/room` was opened with two fresh live accounts: the room rendered
with its 10 starting objects, the nav shows **Our Room** without the "soon" tag, and both
accounts were deleted afterwards, leaving the live database empty.

### Not verified / limits

- The two-account runs were scripted (Playwright) against the dev server on the live
  Supabase project. A human "two hands at once" session was not performed; simultaneity was
  tested by opening both windows at the same time and acting from one.
- Reconnect behaviour was verified by design (subscribe callback refetches on reconnect) but
  a real network drop was not simulated in the automated run.
- Rotation was verified for wall art and furniture in the UI; a rotated rug keeps its
  ellipse shadow direction, which is cosmetic only.
- Browser zoom and very small phones (< 360 px) were not checked.

## 14. Our Room V2 — real art and the first furnished room

`/room-v2` is the new isometric dollhouse. It is reachable by URL only and does not touch the
Milestone 3 room (`/room`, `components/room/*`, `lib/room.ts`, `rooms`, `room_items`,
`room_notes` are unchanged). There is no editing, no saving, no characters and no notes yet.

### Free art packs

| Pack | Author | Licence | Attribution | Source |
| --- | --- | --- | --- | --- |
| Pixel house furniture | hooded crow (sweeetpotato) | CC-BY 4.0 | Required | <https://opengameart.org/content/pixel-house-furniture> |
| Isometric Furniture and Walls | hawkbirdtree | CC0 1.0 | Not required | <https://opengameart.org/content/isometric-furniture-and-walls> |
| cottage core bedroom furniture set | Pixelandbeans | CC-BY 4.0 | Required | <https://opengameart.org/content/cottage-core-bedroom-furniture-set> |

The two CC-BY attributions are shown in the app under the room and in
[`features/room-v2/assets/CREDITS.md`](features/room-v2/assets/CREDITS.md), which also lists the
packs that were rejected (GPL 3.0, 3D renders, too thin) and what is still missing.

### The catalogue

76 items across the twelve categories. Counts: bedroom 16, living room 9, tables and chairs 6,
office and computers 1, storage and bookshelves 7, plants and flowers 7, lamps and lighting 2,
rugs and carpets 8, wall decorations 7, kitchen 5, decorative objects 8, and **electronics 0**.
No free isometric pixel-art TV, monitor or radio was found, so that category is left empty with
an integration point instead of a fake sprite.

`features/room-v2/assets/catalogue.json` is the single source of truth. Every entry carries the
catalogue key the database will store, its name, category, artist pack, sheet, pixel rect,
footprint in cells, layer (floor / rug / wall), whether it may be flipped, its recolour slots
and its future interaction (`light` for lamps and stoves, `toggle` for cupboards).

### How the art is built

```
python3 scripts/room-v2-build-atlas.py     # crops the packs -> public/room-v2/atlas.png + atlas.json
python3 scripts/room-v2-preview.py         # renders the room offscreen to tmp-art/room-preview.png
```

Both are development tools, not app dependencies: the site only loads the finished atlas. They
need Pillow. The source sheets stay next to their credit in `public/room-v2/source/<pack>/`.

Each room cell is 32 x 16 px and one art pixel is one world unit, so sprites are never scaled
and stay sharp. The floor is the pack's wood plank tile; walls, skirting, windows and the
doorway are drawn in code (`engine/room-scene.ts`).

### What the room looks like now

A 24 x 24 dollhouse with two back walls, a dado rail, baseboards, thick wall tops, three lit
windows and a doorway. Along the walls: wardrobes, bookcases, cupboards, beds, a desk, a
stove, an oven and a fireplace. In the middle: a red sofa on a patterned rug with a coffee
table, a dining table with four chairs, a reading corner, and a kitchen table. Eight rugs, seven
potted plants and the wall banners, mirrors, clock and shelves fill the rest. Highly detailed
pixel art, warm browns and creams, painted in isometric depth order (wall art behind, rugs
under, furniture sorted by the front cell of its footprint).

The old code-drawn blocks are still in `engine/placeholder-atlas.ts` + `engine/placeholder-scene.ts`
behind `USE_PLACEHOLDER_ART` in `features/room-v2/assets/manifest.ts`. It is `false`: the
default view always uses the real packs.

### Not verified

## 15. Our Room V2 — the placement editor

`/room-v2` now has a **Decorate** button. It is off by default, so the room still opens as a
read-only dollhouse. In decorate mode the floor grid appears, pieces can be picked up and the
furniture panel opens.

### What a person can do

- **Drag a piece.** It snaps to the 24 x 24 grid, a soft highlight shows the cells it will take,
  and its depth follows the cell it would land on. A drop outside the room, or a wall piece on a
  window or the doorway, is refused and the piece goes back.
- **Click to select, Escape to deselect.** Arrow keys nudge by one cell; Delete or Backspace
  removes the piece. `R` rotates, `F` flips.
- **Rotate and flip** from the toolbar too. Rotation comes from the catalogue's `rotations`
  field, and a quarter turn swaps the width and depth of the footprint. Wall pieces only accept
  one rotation because they hang flat on a 2:1 wall face.
- **Add furniture** from the side panel: 76 pieces in their 12 categories, each with its sprite
  and name. A new piece lands in the middle of the room, or on a free wall cell for wall pieces.
- **Undo and redo** with the buttons, ⌘/Ctrl+Z and ⌘/Ctrl+Shift+Z (or Ctrl+Y). The last 40
  actions are kept.
- **Pan and zoom as before**: mouse drag or one finger on the floor, two fingers to pinch, wheel
  to zoom, double click to fit. In decorate mode a drag that starts on a piece moves it; a drag
  that starts on the floor pans.

### What is saved, and when

Only `room_v2_objects` is written. A change is debounced by 700 ms, so one drag is one save.
Each save sends the smallest diff (inserts, updates, deletes) and every update or delete carries
the revision the browser loaded. If the row moved on, the revision trigger and the
`.eq('revision', …)` filter refuse the write, the chip turns red with a plain message, and the
room falls back to the last saved state. Nothing is half-written.

The first visit to an empty room writes the 87 starting placements, so both members open the
same furnished room.

The chip beside the title shows `View only`, `Decorate`, `Saving…`, `Saved` or `Not saved`.

### Limits

- The art has one view per piece, so a quarter turn mirrors the sprite and swaps the footprint
  instead of showing newly drawn angles. Flip is exact art; rotation is the closest honest
  approximation without more sprites.
- Furniture changes are not pushed live: the other person sees a moved piece after they reload.
  (Characters do move live — see the next section.)
- `python3 scripts/room-v2-hit-test.py` checks picking, occlusion and the drop rules offscreen.
  The Pixi canvas itself was still not seen running here (no WebGL in this browser).

## 16. Not verified (art step)

- **The canvas was not seen rendering in a browser.** The cloud browser cannot run WebGL (a
  bare Pixi `Application.init` hangs there too), so the room was checked by rendering it
  offscreen with `scripts/room-v2-preview.py` — same atlas, same placements, same depth rule —
  and by looking at that PNG. The live Pixi render, the camera fit and the pointer controls
  still need a real browser.

## 17. Our Room V2 — characters, walking and live sync

Each person now has a character in the dollhouse. Both stand where they left them, walk around
the furniture, and see each other move.

### What a person sees and can do

- **Two characters.** The room owner is the guest in the red top, the partner the same character
  in teal — one free sheet, two palette swaps (`characters.variants` in `catalogue.json`).
- **Their own name above their head**, on a dark pill so it stays readable over furniture. Name
  labels are never depth sorted, so a character behind a sofa is still labelled.
- **Tap or click the floor to walk there.** The walk takes the shortest four-direction path
  around every furniture footprint; a tap inside a sofa or a bed goes to the nearest free cell
  beside it. The walk cycle plays only while the character moves, and it faces the way it goes
  (four directions: down, up, left, right — left is the mirrored right view from the same sheet).
- **Depth matches the furniture.** A character uses the same `(x + y) * 10 + bias` rule, so it
  passes behind a sofa and comes out in front of it. The name label is drawn in a layer above
  the room, so it never disappears.
- **The partner moves smoothly.** Their steps arrive as small broadcasts; the sprite glides to
  each one and plays its walk cycle while it moves, so nothing jumps between messages.
- **Order and reach on a small screen.** The name line under the canvas names both people,
  marks which one is you, and shows the partner's cell (or "has not stood here yet"), so the
  character is not the only way to know where they are. Walking is a tap — no drag needed — and
  a tap is only a tap when the finger stays within 4 px, so panning never sends a character off.
- **Decorate mode wins.** In decorate mode a tap selects nothing and never walks, a drag starts
  on furniture only, and characters keep their places. Leaving decorate mode returns them to
  normal.

### How the partner's movement is synced

One Supabase Realtime channel per room, `room-v2:<spaceId>` (the topic the RLS policy already
allows for members). The browser sends a `move` broadcast with its cell position and facing at
most ten times a second while walking; the receiver interpolates. Presence carries the name and
palette, so a name and a colour appear without waiting for the first step.

On a dropped socket the channel status turns to `CHANNEL_ERROR`/`TIMED_OUT`/`CLOSED`, the chip
beside the title says **Reconnecting…** instead of freezing, the last stored row of the partner
is read again (`loadCharacterStatesAction`) and their character is placed there, and the channel
is rebuilt every four seconds until it subscribes. When it comes back the chip returns to
**Live**. The channel is closed on unmount.

### What is stored, and when

The position lives in `room_v2_character_states`, one row per person per room, in the table's
existing `home_cell_x`, `home_cell_y`, `facing`, `sprite_key` and `palette` columns — no schema
change. Walking writes at most once a second and once on arrival, so a reload puts the character
back where it stopped. Writes carry the revision that was loaded and send `revision + 1`, the
same guard as the furniture; a refused write is ignored and the next step retries.

### Checks

- `python3 scripts/room-v2-path-test.py` — the real seed layout: 72 footprints cover 93 cells;
  a corner-to-corner walk exists, every step is one cell, and it crosses no footprint; every cell
  of every floor piece resolves to the nearest free cell; a tap outside the room and a sealed
  pocket have no walk; an empty room walks the shortest way. 10/10.
- `npx tsc --noEmit`, `npx eslint .` and `next build` pass.

### Not verified here

- **The characters were not seen walking in a browser.** WebGL still cannot start in this cloud
  browser, so the walk cycle, the depth sort against furniture, the label layer and the live
  broadcast were not watched on screen. The frames themselves were checked in the built atlas
  (32 frames: 2 palettes × 4 directions × 4 steps), and the pathfinding was checked offscreen.
  A real browser and two windows are needed to confirm the feel of the walking speed (3.2 cells
  a second, 8 frames a second) and the smoothness of the partner's interpolation.
- The sample sheet has no separate idle pose, so a standing character shows frame 0 of its walk.

### Licence of the character art


**CC-BY-SA 3.0** — "Isometric 32x16 Person sprite" by Leonhard Vogt,
<https://opengameart.org/content/isometric-32x16-person-sprite>. It is the only free sheet
found with four isometric directions, a walk cycle and a 16 x 32 pixel frame that fits this
32 x 16 tile room; the CC0 character packs in the same search are top-down, not isometric. The
share-alike term therefore covers the character sprite in this project — the rest of the room
is unchanged. Attribution is in the app under the canvas and in
`features/room-v2/assets/CREDITS.md`.


## 17b. Our Room V2 — notes and switches

### Notes

- **Leave a note.** In view mode the button `Leave a note` arms a tap: tap a wall or the floor and a
  small form opens. Type up to 280 plain characters, pick one of six paper colours, and press
  `Pin it here`. `Put it on the floor` / `Put it on the wall` moves it to the other face.
- **Read a note.** Hover the mouse over a note or tap it. The full text opens under the room with
  the writer's name and when it was written in plain words (`Sam · 5 minutes ago`). Notes carry
  three ruled lines on the paper, so the room stays quiet.
- **Edit or delete.** Tap a note, then `Edit` or `Delete`. Either person can do both; the note
  keeps the name of the person who wrote it.
- **Live.** A saved note is broadcast on `room-v2:<spaceId>` and appears in the other window with
  no reload. A deleted one disappears there too. After a reconnect the notes are read back from
  the table.
- **It stays out of the way.** A note is drawn above the furniture on its cell and never blocks a
  walk. Notes are not part of the furniture list, so decorate mode never drags one.
- **Saved** in `room_v2_notes` with the same revision guard as the furniture: an edit sends
  `revision + 1` and filters on the revision it loaded, and a refused write says so plainly.

### Furniture switches

- **Lights (6 pieces).** A tap on a table lamp, lantern, stove, oven, fireplace or brick stove
  switches it on or off. A light that is on throws a warm pool on the floor; when every light is
  off the whole room darkens a little.
- **Doors (6 pieces).** A tap on a wardrobe, cabinet or cupboard opens or closes it. The state is
  kept and shared, and the room says so in a line of text. There is no second sprite of an open
  door in the free packs, so the piece itself does not change shape — this is stated rather than
  faked with a stretched sprite.
- **Windows (3, drawn in code).** A tap on a window draws a curtain across it or opens it to the
  night.
- **Wall pieces (7).** A tap on a banner, a mirror, the wall shelf, the clock or the hanging plant
  shows one calm line of text about it.
- **Everything else does nothing.** 55 of the 76 catalogue pieces have `"interaction": "none"`
  (beds, sofas, tables, rugs, plants, kitchen things and so on). A tap on one of them walks the
  character there instead of inventing a behaviour. **There is no computer or screen piece at
  all** — the `electronics` category is still empty because no free sprite was found — so the
  requested on/off for a computer has nothing to act on yet.
- **Tap order in view mode:** a spot for a new note, then a note, then a window, then an
  interactive piece, then the floor to walk. In decorate mode a tap still selects the piece.

### What is shared and what is only local

- **Shared and stored:** the notes, and every switch in
  `room_v2_configurations.shared_state` (`{"off": [ids], "open": [ids], "cur": ["north:0.12"]}`).
  Only switches that differ from the default are listed, so a quiet room stores a few bytes; the
  full object with all 12 pieces switched and all 3 curtains drawn is 549 bytes, under the
  column's 600-byte check. The configuration row keeps the same `revision` guard.
- **Local only:** which note card is open, the hover highlight, the half-typed note, the light
  glow animation, and the line of text under the room. None of these is stored or sent.
- **Live, not stored:** the Realtime `note` and `room` broadcasts. A missed message is repaired by
  the reconnect resync, which reads notes, switches and the partner's place again.

### Checks

- `python3 scripts/room-v2-note-light-test.py` — 14/14: a wall note on any wall cell lands inside
  that wall (44 px above the floor line), a floor note lands on its diamond centre, the full
  switch object fits the 600-byte column and survives a save/load round trip, a light switched
  back on leaves the list, and the revision contract accepts only the next revision.
- `python3 scripts/room-v2-hit-test.py` (10/10) and `python3 scripts/room-v2-path-test.py` (10/10)
  still pass; `npx tsc --noEmit`, `npx eslint .` and `next build` pass.

### Not verified here

- **None of this was watched on screen.** WebGL still does not start in this cloud browser, so
  the note paper, the glow, the dark room and the curtain were not seen drawn. The note positions
  were checked with the same formula offscreen, but the look of the paper, the glow strength
  (`0.05`–`0.1` alpha) and the dark overlay (`0.34` over the walls, `0.22` over the floor) need a
  real browser to judge.
- **Two windows were not used,** by instruction. So the live note broadcast, the shared switch
  broadcast and the reconnect resync are written but untested end to end.
