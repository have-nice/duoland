# DUOLAND

A private digital world built for **exactly two people**. This repository contains
**Milestones 1 and 2**: authentication, the two-person connection system, a real-time
private chat with private image sharing, emoji, and unread / browser notifications.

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
| Placeholders | **Our Room**, **Our Pet**, **Memories** — navigable, clearly marked "coming soon", deliberately without any fake functionality |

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
```

Indexes cover `space_members(space_id)`, `messages(space_id, seq desc)`,
`messages(sender_id)`, `invitations(space_id)` and the unique constraints above.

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
  globals.css        design tokens, glass surfaces, aurora animation
components/
  ui/                button, field primitives, avatar
  auth/              auth forms
  setup/             create/join/invite panels
  chat/              chat room, message bubbles, emoji picker, image bubble + viewer
  layout/            responsive app shell (desktop nav + mobile tab bar)
  profile/           identity form, notification settings
lib/
  supabase/          browser, server and session-refresh clients
  auth.ts            server auth + space context (members, partner, invite)
  chat.ts            message queries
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
runs 49 checks: signup trigger, space creation, second join, refusal of a third member,
one-space-per-user, RLS isolation between spaces, sender spoofing, receipts, message
validation, **three simultaneous joins resolving to exactly one winner**, invite rate
limiting, Realtime channel authorisation, storage folder isolation, and the Milestone 2
rules: image path binding, mime rejection, unread counting, bucket limits and
`chat-images` read/write/delete isolation.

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
