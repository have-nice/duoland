import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CreateSpaceForm, JoinSpaceForm } from "@/components/setup/space-forms";
import { InvitePanel } from "@/components/setup/invite-panel";
import { ProfileForm } from "@/components/profile/profile-form";
import { ConfigNotice } from "@/components/config-notice";
import { Avatar } from "@/components/ui/avatar";
import { getSignedAvatarUrl, getSpaceContext, requireAuth } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { getOrigin } from "@/lib/origin";

export const metadata: Metadata = { title: "Initial setup · DUOLAND" };
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (!isSupabaseConfigured) return <ConfigNotice />;

  const { supabase, user, profile } = await requireAuth();
  const space = await getSpaceContext(supabase, user.id);

  if (space?.isActive) redirect("/dashboard");

  const avatarUrl = await getSignedAvatarUrl(supabase, profile?.avatar_path);
  const origin = await getOrigin();
  const hasUsername = Boolean(profile?.username);
  const step = !hasUsername ? 1 : 2;

  return (
    <div className="relative min-h-dvh overflow-hidden px-5 py-10">
      <div className="aurora -top-40 left-1/4 size-[480px] bg-violet-600/30" />
      <div className="aurora bottom-0 -right-32 size-[420px] bg-fuchsia-600/20" style={{ animationDelay: "4s" }} />

      <div className="relative z-10 mx-auto w-full max-w-5xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-violet-400 via-purple-500 to-fuchsia-500 text-sm font-bold text-white">
              D
            </span>
            <span className="text-sm font-semibold tracking-[0.3em] text-white uppercase">Duoland</span>
          </Link>
          <div className="flex items-center gap-3 text-xs text-mist">
            <Avatar url={avatarUrl} name={profile?.username} size={30} ring={false} />
            <span className="max-w-[160px] truncate">{profile?.username ?? user.email}</span>
          </div>
        </header>

        <div className="mt-10 grid gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
          <div>
            <p className="font-mono text-[10px] tracking-[0.32em] text-violet-300/60 uppercase">
              Initial setup · step {step} of 2
            </p>
            <h1 className="mt-4 text-4xl leading-tight font-semibold text-white sm:text-5xl">
              {step === 1 ? (
                <>
                  First, who are
                  <br />
                  <span className="text-gradient">you here?</span>
                </>
              ) : (
                <>
                  Build the world
                  <br />
                  <span className="text-gradient">only you two share.</span>
                </>
              )}
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-mist">
              {step === 1
                ? "Choose the name your person will see. You can change it later in settings."
                : "One of you creates the DUOLAND and sends the invitation. The other steps in with the code. After that, the door stays shut."}
            </p>

            <ol className="mt-8 space-y-3 text-xs">
              {[
                { label: "Your identity", done: hasUsername, active: step === 1 },
                { label: "Create or join", done: Boolean(space), active: step === 2 },
                { label: "Two seats sealed", done: Boolean(space?.isActive), active: false },
              ].map((item) => (
                <li key={item.label} className="flex items-center gap-3">
                  <span
                    className={`grid size-6 place-items-center rounded-full border text-[10px] ${
                      item.done
                        ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                        : item.active
                          ? "border-violet-300/50 bg-violet-500/20 text-violet-100"
                          : "border-violet-300/15 text-violet-200/40"
                    }`}
                  >
                    {item.done ? "✓" : "·"}
                  </span>
                  <span className={item.done ? "text-violet-100/80" : "text-violet-200/45"}>{item.label}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="glass halo rounded-3xl p-6 sm:p-8">
            {!hasUsername ? (
              <>
                <h2 className="text-lg font-semibold text-white">Your identity</h2>
                <p className="mt-1.5 mb-6 text-sm text-mist">
                  A name and a face. That is all your person needs.
                </p>
                <ProfileForm
                  username={profile?.username ?? null}
                  avatarUrl={avatarUrl}
                  submitLabel="Continue"
                />
              </>
            ) : space ? (
              <>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Waiting for your person</h2>
                    <p className="mt-1.5 text-sm text-mist">
                      The world exists. One seat is still empty.
                    </p>
                  </div>
                  <span className="rounded-full border border-amber-300/25 bg-amber-400/10 px-3 py-1 text-[10px] tracking-[0.18em] text-amber-200/90 uppercase">
                    1 / 2
                  </span>
                </div>

                <div className="mt-6">
                  {space.invitation ? (
                    <InvitePanel code={space.invitation.code} origin={origin} />
                  ) : (
                    <p className="rounded-2xl border border-amber-300/20 bg-amber-400/5 p-4 text-sm text-amber-100/80">
                      Your invitation expired. Generate a new code above from the dashboard.
                    </p>
                  )}
                </div>
              </>
            ) : (
              <>
                <h2 className="text-lg font-semibold text-white">Two ways in</h2>
                <p className="mt-1.5 mb-6 text-sm text-mist">
                  Create the world, or join the one your person already made.
                </p>

                <div className="space-y-6">
                  <div className="rounded-2xl border border-violet-300/12 bg-black/20 p-5">
                    <p className="font-mono text-[10px] tracking-[0.28em] text-violet-200/50 uppercase">
                      Option A · I am first
                    </p>
                    <h3 className="mt-2 text-base font-medium text-white">Create our world</h3>
                    <div className="mt-4">
                      <CreateSpaceForm />
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="divider flex-1" />
                    <span className="font-mono text-[10px] tracking-[0.24em] text-violet-200/30 uppercase">or</span>
                    <div className="divider flex-1" />
                  </div>

                  <div className="rounded-2xl border border-violet-300/12 bg-black/20 p-5">
                    <p className="font-mono text-[10px] tracking-[0.28em] text-violet-200/50 uppercase">
                      Option B · I was invited
                    </p>
                    <h3 className="mt-2 text-base font-medium text-white">Join their world</h3>
                    <div className="mt-4">
                      <JoinSpaceForm />
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
