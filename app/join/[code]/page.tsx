import Link from "next/link";
import { redirect } from "next/navigation";

import { AcceptInvite } from "@/components/setup/accept-invite";
import { ConfigNotice } from "@/components/config-notice";
import { ProfileForm } from "@/components/profile/profile-form";
import { buttonClasses } from "@/components/ui/button";
import { getAuthContext, getSignedAvatarUrl, getSpaceContext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { inviteCodeSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const INVALID_MESSAGE = "This invitation link is incomplete or malformed.";

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center px-5 py-12">
        <ConfigNotice />
      </main>
    );
  }

  const { code: rawCode } = await params;
  const parsed = inviteCodeSchema.safeParse(rawCode);

  const shell = (content: import("react").ReactNode) => (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5 py-12">
      <div className="aurora -top-32 left-1/3 size-[460px] bg-violet-600/32" />
      <div className="aurora bottom-0 right-0 size-[380px] bg-fuchsia-600/20" style={{ animationDelay: "3s" }} />
      <div className="relative z-10 w-full max-w-md">{content}</div>
    </main>
  );

  if (!parsed.success) {
    return shell(
      <div className="glass halo space-y-4 rounded-3xl p-8 text-center">
        <h1 className="text-xl font-semibold text-white">Invitation not recognised</h1>
        <p className="text-sm text-mist">{INVALID_MESSAGE} Ask your person to send it again.</p>
        <Link href="/" className={buttonClasses("secondary", "sm")}>
          Back to DUOLAND
        </Link>
      </div>,
    );
  }

  const code = parsed.data;
  const context = await getAuthContext();

  if (!context) {
    const next = `/join/${code}`;
    return shell(
      <div className="glass halo space-y-6 rounded-3xl p-8">
        <div>
          <p className="font-mono text-[10px] tracking-[0.32em] text-violet-300/60 uppercase">
            You were invited
          </p>
          <h1 className="mt-3 text-2xl font-semibold text-white">Someone saved you a seat.</h1>
          <p className="mt-2 text-sm leading-relaxed text-mist">
            This invitation opens a private DUOLAND world. Sign in, or create your account, to step
            inside.
          </p>
        </div>

        <div className="rounded-2xl border border-violet-300/15 bg-black/35 p-4 text-center">
          <p className="font-mono text-[10px] tracking-[0.28em] text-violet-200/45 uppercase">Code</p>
          <p className="mt-2 font-mono text-lg tracking-[0.28em] text-violet-100">{code}</p>
        </div>

        <div className="space-y-2">
          <Link
            href={`/register?next=${encodeURIComponent(next)}`}
            className={buttonClasses("primary", "lg", "w-full")}
          >
            Create my account
          </Link>
          <Link href={`/login?next=${encodeURIComponent(next)}`} className={buttonClasses("secondary", "md", "w-full")}>
            I already have an account
          </Link>
        </div>
      </div>,
    );
  }

  const space = await getSpaceContext(context.supabase, context.user.id);
  if (space) redirect("/dashboard");

  const avatarUrl = await getSignedAvatarUrl(context.supabase, context.profile?.avatar_path);

  return shell(
    <div className="glass halo space-y-6 rounded-3xl p-8">
      <div>
        <p className="font-mono text-[10px] tracking-[0.32em] text-violet-300/60 uppercase">
          Invitation
        </p>
        <h1 className="mt-3 text-2xl font-semibold text-white">
          {context.profile?.username ? `Step inside, ${context.profile.username}.` : "One name, then the door."}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-mist">
          {context.profile?.username
            ? "Joining uses this code once. After that your world is sealed at two members."
            : "Pick the name your person will see, then accept the invitation below."}
        </p>
      </div>

      <div className="rounded-2xl border border-violet-300/15 bg-black/35 p-4 text-center">
        <p className="font-mono text-[10px] tracking-[0.28em] text-violet-200/45 uppercase">Code</p>
        <p className="mt-2 font-mono text-lg tracking-[0.28em] text-violet-100">{code}</p>
      </div>

      {context.profile?.username ? (
        <AcceptInvite code={code} />
      ) : (
        <ProfileForm
          username={context.profile?.username ?? null}
          avatarUrl={avatarUrl}
          submitLabel="Save and continue"
        />
      )}
    </div>,
  );
}
