/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/cn";

export function Avatar({
  url,
  name,
  size = 40,
  ring = true,
  className,
}: {
  url?: string | null;
  name?: string | null;
  size?: number;
  ring?: boolean;
  className?: string;
}) {
  const label = (name ?? "?").replace(/^@/, "");
  const initial = label.slice(0, 1).toUpperCase() || "?";

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-violet-500/70 via-purple-600/60 to-fuchsia-500/50 font-medium text-white",
        ring && "ring-1 ring-violet-200/25",
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.38)) }}
    >
      {url ? (
        <img src={url} alt={label ? `${label}'s avatar` : "Avatar"} className="size-full object-cover" />
      ) : (
        <span aria-hidden>{initial}</span>
      )}
      {url ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
