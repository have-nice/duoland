"use client";

import { create } from "zustand";

/**
 * Unread state for the one conversation. One global store is enough because a
 * user belongs to exactly one space; the value is seeded from the server on
 * first render and then maintained by Realtime.
 */
type InboxState = {
  unread: number;
  setUnread: (count: number) => void;
  add: (amount?: number) => void;
  clear: () => void;
};

export const useInbox = create<InboxState>()((set) => ({
  unread: 0,
  setUnread: (count) => set({ unread: Math.max(0, count) }),
  add: (amount = 1) => set((state) => ({ unread: state.unread + amount })),
  clear: () => set({ unread: 0 }),
}));
