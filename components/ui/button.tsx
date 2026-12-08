import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-55 active:scale-[0.985] whitespace-nowrap";

const variants: Record<Variant, string> = {
  primary:
    "bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500 text-white shadow-[0_18px_40px_-18px_rgba(139,92,246,0.9)] hover:brightness-110 hover:shadow-[0_22px_48px_-16px_rgba(139,92,246,1)]",
  secondary:
    "border border-violet-300/20 bg-white/[0.04] text-violet-100 hover:border-violet-300/40 hover:bg-white/[0.08]",
  ghost: "text-violet-200/80 hover:bg-white/[0.06] hover:text-white",
  danger:
    "border border-rose-400/25 bg-rose-500/10 text-rose-200 hover:border-rose-400/50 hover:bg-rose-500/20",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-sm",
  md: "h-11 px-6 text-sm",
  lg: "h-12 px-7 text-base",
};

export function buttonClasses(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cn(base, variants[variant], sizes[size], extra);
}

export function Button({
  variant,
  size,
  pending,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  pending?: boolean;
}) {
  return (
    <button
      {...rest}
      disabled={disabled || pending}
      className={buttonClasses(variant, size, className)}
      aria-busy={pending || undefined}
    >
      {pending ? <Spinner /> : null}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn("size-4 animate-spin rounded-full border-2 border-white/30 border-t-white", className)}
      aria-hidden
    />
  );
}
