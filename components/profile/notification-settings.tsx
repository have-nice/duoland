"use client";

import { useState } from "react";

import { cn } from "@/lib/cn";
import {
  requestNotifyPermission,
  setNotifyEnabled,
  useNotificationState,
} from "@/lib/notifications";

/**
 * Settings switch for browser notifications.
 * The browser permission prompt is requested only when the switch is turned on
 * and the permission is still "default" — never again after a decline.
 */
export function NotificationSettings() {
  const { supported, permission, enabled } = useNotificationState();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const toggle = async () => {
    if (busy) return;
    setNote(null);

    if (enabled) {
      setNotifyEnabled(false);
      return;
    }

    if (!supported) {
      setNote("This browser cannot show notifications.");
      return;
    }

    setBusy(true);
    const state = permission === "default" ? await requestNotifyPermission() : permission;
    setBusy(false);

    if (state === "granted") {
      setNotifyEnabled(true);
      setNote("On. You will get a notification when a message arrives while this tab is in the background.");
      return;
    }

    setNotifyEnabled(false);
    setNote(
      state === "denied"
        ? "Notifications are blocked for this site. Allow them in your browser settings, then reload."
        : "Permission was not granted.",
    );
  };

  return (
    <section className="glass rounded-3xl p-6">
      <h2 className="text-sm font-semibold tracking-[0.18em] text-violet-100/80 uppercase">
        Notifications
      </h2>
      <p className="mt-3 text-xs leading-relaxed text-violet-200/45">
        Desktop notifications appear when DUOLAND is open in a background tab. Nothing is sent when
        the tab is closed.
      </p>

      <button
        type="button"
        onClick={toggle}
        disabled={busy || !supported}
        aria-pressed={enabled}
        className="mt-5 flex w-full items-center justify-between gap-4 rounded-2xl border border-violet-300/12 bg-black/25 px-4 py-3 text-left transition-colors hover:border-violet-300/25 disabled:opacity-60"
      >
        <span>
          <span className="block text-sm text-violet-50">Message notifications</span>
          <span className="block text-[11px] text-violet-200/45">
            {!supported
              ? "Not supported in this browser"
              : permission === "denied"
                ? "Blocked in browser settings"
                : enabled
                  ? "On · background tab only"
                  : "Off"}
          </span>
        </span>
        <span
          className={cn(
            "relative h-6 w-11 shrink-0 rounded-full border transition-colors",
            enabled ? "border-violet-300/40 bg-violet-500/70" : "border-violet-300/20 bg-white/[0.06]",
          )}
          aria-hidden
        >
          <span
            className={cn(
              "absolute top-0.5 size-4.5 rounded-full bg-white transition-all",
              enabled ? "left-[1.35rem]" : "left-0.5",
            )}
          />
        </span>
      </button>

      {note ? <p className="mt-3 text-[11px] leading-relaxed text-violet-200/50">{note}</p> : null}
    </section>
  );
}
