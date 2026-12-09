import type { Metadata } from "next";
import Link from "next/link";

import { logoutAction } from "@/app/(auth)/actions";
import { NotificationSettings } from "@/components/profile/notification-settings";
import { ProfileForm } from "@/components/profile/profile-form";
import { Avatar } from "@/components/ui/avatar";
import { buttonClasses } from "@/components/ui/button";
import { getSignedAvatarUrl, getSpaceContext, requireAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Profile · DUOLAND" };
export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const { supabase, user, profile } = await requireAuth();
  const avatarUrl = await getSignedAvatarUrl(supabase, profile?.avatar_path);
  const space = await getSpaceContext(supabase, user.id);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:py-12">
      <p className="font-mono text-[10px] tracking-[0.32em] text-violet-300/55 uppercase">Settings</p>
      <h1 className="mt-2 text-3xl font-semibold text-white">Profile</h1>
      <p className="mt-2 max-w-xl text-sm text-mist">
        How you appear inside your DUOLAND. Only your person can see this.
      </p>

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="glass halo rounded-3xl p-6 sm:p-8">
          <ProfileForm
            username={profile?.username ?? null}
            avatarUrl={avatarUrl}
            email={user.email}
            submitLabel="Save changes"
          />
        </section>

        <div className="space-y-5">
          <section className="glass rounded-3xl p-6">
            <h2 className="text-sm font-semibold tracking-[0.18em] text-violet-100/80 uppercase">
              Your world
            </h2>

            <div className="mt-5 flex items-center gap-3">
              <Avatar url={avatarUrl} name={profile?.username} size={44} />
              <div className="min-w-0">
                <p className="truncate text-sm text-violet-50">@{profile?.username ?? "unnamed"}</p>
                <p className="text-[11px] text-violet-200/45">
                  {profile ? `Member since ${formatDate(profile.created_at)}` : "Profile pending"}
                </p>
              </div>
            </div>

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-violet-200/45">Connection</dt>
                <dd className="text-violet-50">
                  {space ? (space.isActive ? "Sealed · 2 of 2" : "Waiting · 1 of 2") : "Not connected"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-violet-200/45">Your person</dt>
                <dd className="text-violet-50">@{space?.partner?.username ?? "—"}</dd>
              </div>
            </dl>

            {!space ? (
              <Link href="/setup" className={buttonClasses("secondary", "sm", "mt-5 w-full")}>
                Finish setup
              </Link>
            ) : null}
          </section>

          <NotificationSettings />

          <section className="glass rounded-3xl p-6">
            <h2 className="text-sm font-semibold tracking-[0.18em] text-violet-100/80 uppercase">
              Account
            </h2>
            <p className="mt-3 text-xs leading-relaxed text-violet-200/45">
              Password resets are handled by email. Signing out ends this session on this device
              only.
            </p>

            <div className="mt-5 space-y-2">
              <Link href="/forgot-password" className={buttonClasses("secondary", "sm", "w-full")}>
                Reset password by email
              </Link>
              <form action={logoutAction}>
                <button type="submit" className={buttonClasses("danger", "sm", "w-full")}>
                  Sign out
                </button>
              </form>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
