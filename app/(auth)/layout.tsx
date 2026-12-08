import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 py-10">
      <div className="aurora -top-32 -left-24 size-[420px] bg-violet-600/40" />
      <div className="aurora top-1/3 -right-32 size-[380px] bg-fuchsia-600/25" style={{ animationDelay: "3s" }} />
      <div className="aurora -bottom-40 left-1/3 size-[460px] bg-sky-500/15" style={{ animationDelay: "6s" }} />

      <Link href="/" className="relative z-10 mb-8 flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-2xl bg-gradient-to-br from-violet-400 via-purple-500 to-fuchsia-500 text-lg font-bold text-white shadow-lg shadow-violet-900/40">
          D
        </span>
        <span className="text-lg font-semibold tracking-[0.28em] text-white uppercase">Duoland</span>
      </Link>

      <div className="relative z-10 w-full max-w-md">{children}</div>

      <p className="relative z-10 mt-8 text-center text-xs tracking-[0.2em] text-violet-200/35 uppercase">
        A private world for exactly two
      </p>
    </div>
  );
}
