import { useStore } from "zustand";
import { createStore, type StoreApi } from "zustand/vanilla";

import type { ChatMessage } from "@/lib/types";

export type PresenceState = "online" | "offline";

export type ChatState = {
  messages: ChatMessage[];
  hasMore: boolean;
  loadingOlder: boolean;
  typingName: string | null;
  presence: PresenceState;
  lastSeenAt: string | null;
  addMessage: (message: ChatMessage) => void;
  replaceMessage: (message: ChatMessage) => void;
  prependMessages: (messages: ChatMessage[], hasMore: boolean) => void;
  setHasMore: (hasMore: boolean) => void;
  setLoadingOlder: (loading: boolean) => void;
  setTyping: (name: string | null) => void;
  setPresence: (presence: PresenceState) => void;
};

function bySequence(messages: ChatMessage[]): ChatMessage[] {
  return [...messages].sort((a, b) => a.seq - b.seq);
}

/** One store per open conversation, so two spaces never leak into each other. */
export function createChatStore(initial: {
  messages: ChatMessage[];
  hasMore: boolean;
}): StoreApi<ChatState> {
  let typingTimer: ReturnType<typeof setTimeout> | undefined;

  return createStore<ChatState>()((set, get) => ({
    messages: bySequence(initial.messages),
    hasMore: initial.hasMore,
    loadingOlder: false,
    typingName: null,
    presence: "offline",
    lastSeenAt: null,

    addMessage(message) {
      if (get().messages.some((existing) => existing.id === message.id)) return;
      set({ messages: bySequence([...get().messages, message]) });
    },

    replaceMessage(message) {
      set({
        messages: get().messages.map((existing) =>
          existing.id === message.id ? { ...existing, ...message } : existing,
        ),
      });
    },

    prependMessages(messages, hasMore) {
      const known = new Set(get().messages.map((message) => message.id));
      const incoming = messages.filter((message) => !known.has(message.id));
      set({ messages: bySequence([...incoming, ...get().messages]), hasMore, loadingOlder: false });
    },

    setHasMore(hasMore) {
      set({ hasMore });
    },

    setLoadingOlder(loadingOlder) {
      set({ loadingOlder });
    },

    setTyping(name) {
      if (typingTimer) clearTimeout(typingTimer);
      set({ typingName: name });
      if (name) {
        typingTimer = setTimeout(() => set({ typingName: null }), 4000);
      }
    },

    setPresence(presence) {
      set((state) => ({
        presence,
        lastSeenAt:
          presence === "offline" ? new Date().toISOString() : state.lastSeenAt,
      }));
    },
  }));
}

export function useChatStore<T>(store: StoreApi<ChatState>, selector: (state: ChatState) => T): T {
  return useStore(store, selector);
}
