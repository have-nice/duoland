"use client";

import { useSyncExternalStore } from "react";

/**
 * Browser notification preferences.
 *
 * Rules:
 *  - permission is requested ONLY from an explicit user action (the switch in
 *    Settings), never on load and never twice after a decline;
 *  - the choice is remembered in localStorage;
 *  - delivery is a page-scoped Notification: if the tab is closed there is no
 *    delivery. There is no service worker and no external push service.
 */

const PREF_KEY = "duoland:notifications";
const CHANGE_EVENT = "duoland:notifications-changed";

export type NotificationPermissionState = "unsupported" | "default" | "granted" | "denied";

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function permissionState(): NotificationPermissionState {
  if (!notificationsSupported()) return "unsupported";
  return Notification.permission as NotificationPermissionState;
}

export function isNotifyEnabled(): boolean {
  if (!notificationsSupported()) return false;
  if (permissionState() !== "granted") return false;
  try {
    return localStorage.getItem(PREF_KEY) === "on";
  } catch {
    return false;
  }
}

export function setNotifyEnabled(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(PREF_KEY, "on");
    else localStorage.setItem(PREF_KEY, "off");
  } catch {
    // Private mode: the in-memory default (off) still applies this session.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Must be called from a user gesture (click / change), never on mount. */
export async function requestNotifyPermission(): Promise<NotificationPermissionState> {
  if (!notificationsSupported()) return "unsupported";
  if (Notification.permission !== "default") return permissionState();
  const result = await Notification.requestPermission();
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return result as NotificationPermissionState;
}

/* --------------------------------------------------------------------------
 * React binding
 * Browser state (permission + stored preference) is external state, so it is
 * read with useSyncExternalStore instead of an effect that copies it into
 * component state.
 * ------------------------------------------------------------------------ */

function subscribeToNotifications(callback: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  window.addEventListener("focus", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
    window.removeEventListener("focus", callback);
  };
}

function notificationSnapshot(): string {
  if (!notificationsSupported()) return "0|unsupported|0";
  return `1|${permissionState()}|${isNotifyEnabled() ? 1 : 0}`;
}

const SERVER_SNAPSHOT = "1|default|0";

export function useNotificationState(): {
  supported: boolean;
  permission: NotificationPermissionState;
  enabled: boolean;
} {
  const snapshot = useSyncExternalStore(
    subscribeToNotifications,
    notificationSnapshot,
    () => SERVER_SNAPSHOT,
  );
  const [supported, permission, enabled] = snapshot.split("|");
  return {
    supported: supported === "1",
    permission: permission as NotificationPermissionState,
    enabled: enabled === "1",
  };
}

const shown = new Set<string>();

/**
 * Show one notification per message id, and only while the page is hidden.
 * Returns true when a notification was actually created.
 */
export function notifyMessage({
  id,
  title,
  body,
  onClick,
}: {
  id: string;
  title: string;
  body: string;
  onClick?: () => void;
}): boolean {
  if (!isNotifyEnabled()) return false;
  if (typeof document !== "undefined" && document.visibilityState === "visible") return false;
  if (shown.has(id)) return false;
  shown.add(id);
  if (shown.size > 200) shown.delete(shown.values().next().value as string);

  try {
    const notification = new Notification(title, {
      body,
      tag: `duoland-${id}`,
      icon: "/favicon.ico",
      badge: "/favicon.ico",
      silent: false,
    });
    notification.onclick = (event) => {
      event.preventDefault();
      window.focus();
      onClick?.();
      notification.close();
    };
    return true;
  } catch {
    // Some browsers require a service worker; fail quietly (in-app badge stays).
    return false;
  }
}
