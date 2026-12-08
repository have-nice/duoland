import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/cn";

const control =
  "w-full rounded-2xl border border-violet-300/15 bg-black/30 px-4 py-3 text-[15px] text-violet-50 placeholder:text-violet-200/30 transition-colors focus:border-violet-300/45 focus:bg-black/40 focus:outline-none disabled:opacity-60";

export function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="block space-y-2">
      <span className="flex items-baseline justify-between text-xs font-medium tracking-[0.14em] text-violet-200/60 uppercase">
        {label}
        {hint ? <span className="tracking-normal normal-case text-violet-200/35">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cn(control, className)} />;
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cn(control, "resize-none", className)} />;
}

export function FormMessage({ tone = "error", children }: { tone?: "error" | "success" | "info"; children: ReactNode }) {
  const tones = {
    error: "border-rose-400/25 bg-rose-500/10 text-rose-200",
    success: "border-emerald-400/25 bg-emerald-500/10 text-emerald-200",
    info: "border-violet-300/20 bg-violet-500/10 text-violet-100",
  } as const;

  return (
    <p role="status" className={`rounded-2xl border px-4 py-3 text-sm ${tones[tone]}`}>
      {children}
    </p>
  );
}
