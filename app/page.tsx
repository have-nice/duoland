import Link from "next/link";
import { redirect } from "next/navigation";

import { buttonClasses } from "@/components/ui/button";
import { ConfigNotice } from "@/components/config-notice";
import { getAuthContext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  let signedIn = false;

  if (isSupabaseConfigured) {
    const context = await getAuthContext();
    signedIn = Boolean(context);
    if (signedIn) redirect("/dashboard");
  }

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden">
      <div className="aurora -top-40 left-1/4 size-[520px] bg-violet-600/35" />
      <div className="aurora top-1/2 -right-40 size-[460px] bg-fuchsia-600/20" style={{ animationDelay: "4s" }} />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-violet-400 via-purple-500 to-fuchsia-500 text-sm font-bold text-white shadow-lg shadow-violet-900/40">
            D
          </span>
          <span className="text-sm font-semibold tracking-[0.32em] text-white uppercase">Duoland</span>
        </div>
        <nav className="flex items-center gap-2">
          <Link href="/login" className={buttonClasses("ghost", "sm")}>
            Sign in
          </Link>
          <Link href="/register" className={buttonClasses("secondary", "sm")}>
            Create world
          </Link>
        </nav>
      </header>

      <section className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-14 px-6 py-12 lg:grid-cols-[1.15fr_0.85fr] lg:py-20">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-white/[0.04] px-3.5 py-1.5 font-mono text-[10px] tracking-[0.28em] text-violet-200/70 uppercase">
            <span className="size-1.5 rounded-full bg-violet-300" />
            Milestone 01 · Private world
          </p>

          <h1 className="mt-6 text-5xl leading-[0.98] font-semibold tracking-tight text-white sm:text-6xl lg:text-7xl">
            Two people.
            <br />
            <span className="text-gradient">One world.</span>
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-mist sm:text-lg">
            DUOLAND is not a social network. It is a sealed room for two: one invitation, one
            connection, and a conversation nobody else can read — not even another DUOLAND space.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href={signedIn ? "/dashboard" : "/register"} className={buttonClasses("primary", "lg")}>
              {signedIn ? "Enter your world" : "Begin your world"}
            </Link>
            <Link href="/login" className={buttonClasses("secondary", "lg")}>
              I already have one
            </Link>
          </div>

          <dl className="mt-12 grid max-w-lg grid-cols-3 gap-4">
            {[
              { term: "Members", detail: "2, maximum" },
              { term: "Invites", detail: "single use" },
              { term: "Third wheel", detail: "impossible" },
            ].map((item) => (
              <div key={item.term} className="glass-soft rounded-2xl px-4 py-3">
                <dt className="font-mono text-[10px] tracking-[0.22em] text-violet-200/50 uppercase">
                  {item.term}
                </dt>
                <dd className="mt-1 text-sm font-medium text-violet-50">{item.detail}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative">
          <div className="glass halo rounded-[2rem] p-6">
            {isSupabaseConfigured ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] tracking-[0.3em] text-violet-200/45 uppercase">
                    Wireframe
                  </span>
                  <span className="flex items-center gap-1.5 text-[11px] text-emerald-300/80">
                    <span className="presence-dot size-1.5 rounded-full bg-emerald-400" />
                    sealed
                  </span>
                </div>

                <div className="rounded-2xl border border-violet-300/10 bg-black/25 p-4">
                  <p className="text-[13px] leading-relaxed text-mist">
                    <span className="text-violet-200/50">21:04 ·</span> The door only opens twice.
                  </p>
                  <p className="mt-2 text-[13px] leading-relaxed text-violet-50">
                    <span className="text-violet-200/50">21:04 ·</span> Then it stays closed forever.
                  </p>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-violet-300/10 bg-black/25 p-4">
                  <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-violet-400/80 to-fuchsia-500/70 text-xs font-semibold">
                    A
                  </span>
                  <span className="grid size-9 -translate-x-4 place-items-center rounded-full bg-gradient-to-br from-sky-400/70 to-violet-500/70 text-xs font-semibold ring-2 ring-void">
                    H
                  </span>
                  <span className="text-xs text-mist">2 / 2 seats filled</span>
                </div>
              </div>
            ) : (
              <ConfigNotice />
            )}
          </div>
        </div>
      </section>

      <footer className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-8">
        <div className="divider mb-5" />
        <p className="text-[11px] tracking-[0.18em] text-violet-200/30 uppercase">
          Duoland · milestone 01 · chat, presence, two seats
        </p>
      </footer>
    </main>
  );
}
