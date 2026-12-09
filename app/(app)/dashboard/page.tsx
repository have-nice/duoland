import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { InvitePanel } from "@/components/setup/invite-panel";
import { Avatar } from "@/components/ui/avatar";
import { buttonClasses } from "@/components/ui/button";
import { getSpaceContext, requireAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { getOrigin } from "@/lib/origin";

export const metadata: Metadata = { title: "Dashboard · DUOLAND" };
export const dynamic = "force-dynamic";

const DESTINATIONS = [
  {
    href: "/chat",
    title: "Private Chat",
    description: "Words and photos, sealed between the two of you.",
    state: "open",
  },
  {
    href: "/room",
    title: "Our Room",
    description: "A shared room you decorate together, live.",
    state: "open",
  },
  {
    href: "/pet",
    title: "Our Pet",
    description: "Something small you raise together.",
    state: "soon",
  },
  {
    href: "/memories",
    title: "Memories",
    description: "Moments pinned for later.",
    state: "soon",
  },
];

export default async function DashboardPage() {
  const { supabase, user, profile } = await requireAuth();

  if (!profile?.username) redirect("/setup");

  const space = await getSpaceContext(supabase, user.id);
  if (!space) redirect("/setup");

  const origin = await getOrigin();
  const waitingSeat = !space.isActive;
  const partner = space.partner;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] tracking-[0.32em] text-violet-300/55 uppercase">
            Your world
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-white sm:text-4xl">
            Hello, <span className="text-gradient">{space.me.username ?? profile.username}</span>
          </h1>
        </div>

        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs ${
            space.isActive
              ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200"
              : "border-amber-300/25 bg-amber-400/10 text-amber-200"
          }`}
        >
          <span
            className={`size-1.5 rounded-full ${space.isActive ? "presence-dot bg-emerald-400" : "bg-amber-300"}`}
          />
          {space.isActive ? "Connected · both seats filled" : "Waiting for your person"}
        </span>
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
        <section className="glass halo relative overflow-hidden rounded-3xl p-6 sm:p-8">
          <div className="aurora -top-24 -right-16 size-[280px] bg-violet-600/30" />

          <div className="relative z-10">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-3xl font-semibold tracking-[0.32em] text-white uppercase">Duoland</p>
                <p className="mt-2 font-mono text-[10px] tracking-[0.24em] text-violet-200/40 uppercase">
                  World {space.space.id.slice(0, 8)} · created {formatDate(space.space.created_at)}
                </p>
              </div>
              <span className="rounded-full border border-violet-300/20 bg-white/[0.04] px-3 py-1 font-mono text-[10px] tracking-[0.2em] text-violet-200/60">
                {space.members.length} / 2
              </span>
            </div>

            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              {space.members.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center gap-3 rounded-2xl border border-violet-300/12 bg-black/25 p-3.5"
                >
                  <Avatar url={member.avatarUrl} name={member.username} size={44} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-violet-50">
                      @{member.username ?? "unnamed"}
                    </p>
                    <p className="text-[11px] text-violet-200/45">
                      {member.role === "owner" ? "Opened the world" : "Second seat"} ·{" "}
                      {formatDate(member.joinedAt)}
                    </p>
                  </div>
                </div>
              ))}

              {waitingSeat ? (
                <div className="flex items-center gap-3 rounded-2xl border border-dashed border-violet-300/20 bg-black/15 p-3.5">
                  <span className="grid size-11 place-items-center rounded-full border border-dashed border-violet-300/25 text-violet-200/40">
                    +
                  </span>
                  <div>
                    <p className="text-sm font-medium text-violet-200/60">Empty seat</p>
                    <p className="text-[11px] text-violet-200/35">Reserved for one person</p>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/chat" className={buttonClasses("primary", "md")}>
                {space.isActive ? "Open private chat" : "Preview the chat room"}
              </Link>
              <Link href="/profile" className={buttonClasses("secondary", "md")}>
                Profile & settings
              </Link>
            </div>

            {!space.isActive ? (
              <p className="mt-4 text-xs leading-relaxed text-amber-200/60">
                Chat unlocks the moment your person joins with the invitation. Until then the room
                stays empty by design.
              </p>
            ) : null}
          </div>
        </section>

        <section className="glass rounded-3xl p-6 sm:p-7">
          <h2 className="text-sm font-semibold tracking-[0.18em] text-violet-100/80 uppercase">
            Connection
          </h2>

          <dl className="mt-5 space-y-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-violet-200/45">Status</dt>
              <dd className={space.isActive ? "text-emerald-200" : "text-amber-200"}>
                {space.isActive ? "Sealed" : "Open invitation"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-violet-200/45">Your person</dt>
              <dd className="text-violet-50">@{partner?.username ?? "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-violet-200/45">Seats</dt>
              <dd className="text-violet-50">{space.members.length} of 2</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-violet-200/45">Third member</dt>
              <dd className="text-violet-50">Impossible</dd>
            </div>
          </dl>

          {waitingSeat && space.invitation ? (
            <div className="mt-6 border-t border-violet-300/10 pt-5">
              <InvitePanel code={space.invitation.code} origin={origin} />
            </div>
          ) : null}
        </section>
      </div>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {DESTINATIONS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="group glass-soft relative flex flex-col justify-between gap-6 rounded-2xl p-5 transition-colors hover:border-violet-300/30"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-violet-50">{item.title}</h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[9px] tracking-[0.18em] uppercase ${
                    item.state === "open"
                      ? "bg-emerald-500/15 text-emerald-200"
                      : "border border-violet-300/15 text-violet-200/40"
                  }`}
                >
                  {item.state === "open" ? "open" : "soon"}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-violet-200/45">{item.description}</p>
            </div>
            <span className="text-xs text-violet-300/60 transition-transform group-hover:translate-x-0.5">
              {item.state === "open" ? "Enter →" : "Not built yet →"}
            </span>
          </Link>
        ))}
      </section>
    </div>
  );
}
