import Link from "next/link";

import { buttonClasses } from "@/components/ui/button";

/**
 * Deliberately inert: these screens are navigation placeholders for later
 * milestones. No controls pretend to work.
 */
export function ComingSoon({
  eyebrow,
  title,
  description,
  milestone,
}: {
  eyebrow: string;
  title: string;
  description: string;
  milestone: string;
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col justify-center px-4 py-10 sm:px-6 lg:py-16">
      <div className="glass halo rounded-3xl p-8 sm:p-12">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full border border-violet-300/25 bg-violet-500/10 px-3 py-1 font-mono text-[10px] tracking-[0.26em] text-violet-200/80 uppercase">
            Coming soon
          </span>
          <span className="font-mono text-[10px] tracking-[0.22em] text-violet-200/35 uppercase">
            {milestone}
          </span>
        </div>

        <p className="mt-8 font-mono text-[10px] tracking-[0.32em] text-violet-300/50 uppercase">
          {eyebrow}
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-white sm:text-4xl">{title}</h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-mist">{description}</p>

        <div className="mt-8 rounded-2xl border border-dashed border-violet-300/20 bg-black/20 p-5">
          <p className="text-xs leading-relaxed text-violet-200/45">
            This room is intentionally empty. DUOLAND is built one milestone at a time, and this
            space belongs to a later one — nothing here is wired up yet.
          </p>
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/chat" className={buttonClasses("primary", "sm")}>
            Go to Chat
          </Link>
          <Link href="/dashboard" className={buttonClasses("secondary", "sm")}>
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
