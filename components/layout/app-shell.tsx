"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { logoutAction } from "@/app/(auth)/actions";
import { InboxListener } from "@/components/notifications/inbox-listener";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import { useInbox } from "@/store/inbox";

type NavItem = {
  href: string;
  label: string;
  short: string;
  soon?: boolean;
  icon: ReactNode;
};

const NAV: NavItem[] = [
  {
    href: "/chat",
    label: "Chat",
    short: "Chat",
    icon: (
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H9l-5 4V5.5Z" />
    ),
  },
  {
    href: "/room",
    label: "Our Room",
    short: "Room",
    soon: true,
    icon: <path d="M3 10.5 12 3l9 7.5M5.5 9.5V21h13V9.5" />,
  },
  {
    href: "/pet",
    label: "Our Pet",
    short: "Pet",
    soon: true,
    icon: <path d="M12 20c-3.3 0-6-2-6-4.6 0-1.9 1.6-3.4 3.4-3.4.8 0 1.5.3 2 .8l.6.7.6-.7c.5-.5 1.2-.8 2-.8 1.8 0 3.4 1.5 3.4 3.4C18 18 15.3 20 12 20Zm-4-9a1.8 1.8 0 1 1 0-3.6A1.8 1.8 0 0 1 8 11Zm8 0a1.8 1.8 0 1 1 0-3.6A1.8 1.8 0 0 1 16 11Z" />,
  },
  {
    href: "/memories",
    label: "Memories",
    short: "Memories",
    soon: true,
    icon: <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11ZM4 15l4.5-4 4 3.5L16 11l4 4" />,
  },
];

function NavIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[18px]"
      aria-hidden
    >
      {children}
    </svg>
  );
}

function UnreadBadge({ className }: { className?: string }) {
  const unread = useInbox((state) => state.unread);
  if (unread <= 0) return null;

  return (
    <span
      className={cn(
        "grid min-w-[1.15rem] place-items-center rounded-full bg-fuchsia-500 px-1 text-[10px] leading-[1.15rem] font-semibold text-white",
        className,
      )}
      aria-label={`${unread} unread ${unread === 1 ? "message" : "messages"}`}
    >
      {unread > 9 ? "9+" : unread}
    </span>
  );
}

export function AppShell({
  profile,
  email,
  children,
  spaceId,
  meId,
  partnerName,
  initialUnread,
}: {
  profile: { username: string | null; avatarUrl: string | null };
  email: string | null;
  children: ReactNode;
  spaceId: string | null;
  meId: string;
  partnerName: string | null;
  initialUnread: number;
}) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const isChat = pathname.startsWith("/chat");

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      {spaceId ? (
        <InboxListener
          spaceId={spaceId}
          meId={meId}
          partnerName={partnerName}
          initialUnread={initialUnread}
        />
      ) : null}
      <div className="aurora pointer-events-none -top-40 left-1/4 size-[520px] bg-violet-700/25" />

      <header className="relative z-20 border-b border-violet-300/10 bg-void/40 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-violet-400 via-purple-500 to-fuchsia-500 text-xs font-bold text-white">
              D
            </span>
            <span className="hidden text-[13px] font-semibold tracking-[0.3em] text-white uppercase sm:block">
              Duoland
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "group relative flex items-center gap-2 rounded-full px-3.5 py-2 text-[13px] transition-colors",
                  isActive(item.href)
                    ? "bg-white/[0.09] text-white"
                    : "text-violet-100/55 hover:bg-white/[0.05] hover:text-violet-50",
                )}
              >
                <NavIcon>{item.icon}</NavIcon>
                {item.label}
                {item.href === "/chat" ? <UnreadBadge /> : null}
                {item.soon ? (
                  <span className="rounded-full border border-violet-300/20 px-1.5 py-0.5 text-[9px] tracking-wide text-violet-200/50">
                    soon
                  </span>
                ) : null}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/profile"
              className="flex items-center gap-2 rounded-full border border-violet-300/15 bg-white/[0.04] py-1 pr-3 pl-1 text-xs text-violet-100/80 transition-colors hover:border-violet-300/35 hover:text-white"
            >
              <Avatar url={profile.avatarUrl} name={profile.username ?? email} size={26} ring={false} />
              <span className="max-w-[110px] truncate">{profile.username ?? "Set up"}</span>
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                className="rounded-full px-3 py-2 text-xs text-violet-200/50 transition-colors hover:bg-white/[0.06] hover:text-violet-100"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main
        key={pathname}
        className={cn(
          "page-enter relative z-10 flex-1",
          isChat ? "flex min-h-0 flex-col" : "pb-24 md:pb-10",
        )}
      >
        {children}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-violet-300/12 bg-void/85 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden">
        <div className="mx-auto flex max-w-md items-stretch justify-between">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex flex-1 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[10px]",
                isActive(item.href) ? "text-violet-100" : "text-violet-200/45",
              )}
            >
              <NavIcon>{item.icon}</NavIcon>
              <span>{item.short}</span>
              {item.href === "/chat" ? (
                <UnreadBadge className="absolute top-0.5 right-1.5 text-[9px]" />
              ) : null}
              {item.soon ? (
                <span className="absolute top-0.5 right-1.5 size-1 rounded-full bg-violet-300/40" />
              ) : isActive(item.href) ? (
                <span className="absolute -top-[7px] h-[2px] w-8 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400" />
              ) : null}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
