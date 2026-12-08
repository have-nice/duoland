import Link from "next/link";

/**
 * Shown instead of auth UI when NEXT_PUBLIC_SUPABASE_* are missing.
 * The app never invents credentials: without them it simply refuses to pretend.
 */
export function ConfigNotice() {
  return (
    <div className="glass halo w-full rounded-3xl p-7 sm:p-9">
      <p className="font-mono text-[11px] tracking-[0.35em] text-violet-300/70 uppercase">Setup required</p>
      <h2 className="mt-3 text-2xl font-semibold text-white">Connect your Supabase project</h2>
      <p className="mt-3 text-sm leading-relaxed text-mist">
        DUOLAND is wired up, but this deployment has no database yet. Add the two public keys to
        <code className="mx-1 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[12px] text-violet-200">.env.local</code>
        (or your Vercel project) and redeploy.
      </p>

      <pre className="mt-5 overflow-x-auto rounded-2xl border border-violet-300/15 bg-black/45 p-4 font-mono text-[12px] leading-relaxed text-violet-100/85">
{`NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon public key>`}
      </pre>

      <ol className="mt-6 space-y-2 text-sm text-mist">
        <li>1 · Create a Supabase project.</li>
        <li>
          2 · Apply the migrations in{" "}
          <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[12px] text-violet-200">
            supabase/migrations
          </code>{" "}
          (see README).
        </li>
        <li>3 · Copy the API URL and anon key into the environment.</li>
      </ol>

      <p className="mt-6 text-xs text-violet-200/45">
        Full instructions live in{" "}
        <Link href="/" className="text-violet-300 underline decoration-violet-400/40 underline-offset-2">
          the project README
        </Link>
        .
      </p>
    </div>
  );
}
