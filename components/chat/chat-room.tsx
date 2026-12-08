"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { loadOlderMessagesAction, sendMessageAction } from "@/app/chat/actions";
import { MessageBubble } from "@/components/chat/message-bubble";
import { Avatar } from "@/components/ui/avatar";
import { Spinner } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatDayLabel, formatLastSeen } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { ChatMessage, MemberView } from "@/lib/types";
import { createChatStore, useChatStore } from "@/store/chat";

const EMOJIS = [
  "❤️", "🥰", "😘", "😊", "😂", "🥺", "✨", "🌙", "🌌", "🫶",
  "💜", "🔥", "🌸", "☕", "🎧", "📖", "😴", "🤍", "💫", "🌠",
  "🧸", "🍰", "🎮", "🕯️", "🪐", "💌", "😭", "🙈", "🫂", "🌹",
];

export function ChatRoom({
  spaceId,
  me,
  partner,
  initialMessages,
  initialHasMore,
}: {
  spaceId: string;
  me: MemberView;
  partner: MemberView | null;
  initialMessages: ChatMessage[];
  initialHasMore: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [store] = useState(() =>
    createChatStore({ messages: initialMessages, hasMore: initialHasMore }),
  );

  const messages = useChatStore(store, (state) => state.messages);
  const hasMore = useChatStore(store, (state) => state.hasMore);
  const loadingOlder = useChatStore(store, (state) => state.loadingOlder);
  const typingName = useChatStore(store, (state) => state.typingName);
  const presence = useChatStore(store, (state) => state.presence);
  const lastSeenAt = useChatStore(store, (state) => state.lastSeenAt);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const stickRef = useRef(true);
  const lastTypingSent = useRef(0);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "auto") => {
    const element = listRef.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior });
  }, []);

  const markRead = useCallback(async () => {
    await supabase.rpc("mark_messages_read", { p_space_id: spaceId });
  }, [supabase, spaceId]);

  // ---------------------------------------------------------------- realtime
  useEffect(() => {
    const channel = supabase.channel(`space:${spaceId}`, {
      config: {
        private: true,
        presence: { key: me.id },
        broadcast: { self: false },
      },
    });
    channelRef.current = channel;

    channel.on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "messages", filter: `space_id=eq.${spaceId}` },
      (payload) => {
        const message = payload.new as ChatMessage;
        store.getState().addMessage(message);

        if (message.sender_id !== me.id) {
          // The client is connected, so the message reached the device.
          void supabase.rpc("mark_messages_delivered", { p_space_id: spaceId });
          if (document.visibilityState === "visible") void markRead();
        }
      },
    );

    channel.on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "messages", filter: `space_id=eq.${spaceId}` },
      (payload) => {
        store.getState().replaceMessage(payload.new as ChatMessage);
      },
    );

    channel.on("broadcast", { event: "typing" }, (event) => {
      const payload = event.payload as { user_id?: string; username?: string } | undefined;
      if (!payload?.user_id || payload.user_id === me.id) return;
      store.getState().setTyping(payload.username ?? partner?.username ?? "Your person");
    });

    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState<{ user_id: string }>();
      const others = Object.values(state)
        .flat()
        .filter((entry) => entry.user_id !== me.id);
      store.getState().setPresence(others.length > 0 ? "online" : "offline");
    });

    void channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        void channel.track({
          user_id: me.id,
          username: me.username,
          online_at: new Date().toISOString(),
        });
        void markRead();
      }
    });

    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [supabase, spaceId, me.id, me.username, partner?.username, store, markRead]);

  // Re-read receipts when the tab becomes visible again.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") void markRead();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [markRead]);

  // ---------------------------------------------------------------- scrolling
  useEffect(() => {
    scrollToBottom();
  }, [scrollToBottom]);

  useEffect(() => {
    if (stickRef.current) scrollToBottom("smooth");
  }, [messages.length, scrollToBottom]);

  const onScroll = () => {
    const element = listRef.current;
    if (!element) return;
    stickRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 120;
  };

  // ------------------------------------------------------------------ actions
  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;

    setSending(true);
    setError(null);

    const result = await sendMessageAction(spaceId, body);

    setSending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    setDraft("");
    store.getState().addMessage(result.message);
    stickRef.current = true;
    requestAnimationFrame(() => scrollToBottom("smooth"));
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.focus();
    }
  };

  const loadOlder = async () => {
    const oldest = messages[0];
    if (!oldest || loadingOlder) return;

    const element = listRef.current;
    const previousHeight = element?.scrollHeight ?? 0;

    store.getState().setLoadingOlder(true);
    const result = await loadOlderMessagesAction(spaceId, oldest.seq);

    if (!result.ok) {
      store.getState().setLoadingOlder(false);
      setError(result.error);
      return;
    }

    store.getState().prependMessages(result.messages, result.messages.length === 30);

    requestAnimationFrame(() => {
      const node = listRef.current;
      if (node) node.scrollTop = node.scrollHeight - previousHeight;
    });
  };

  const announceTyping = () => {
    const now = Date.now();
    if (now - lastTypingSent.current < 1500) return;
    lastTypingSent.current = now;
    void channelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { user_id: me.id, username: me.username },
    });
  };

  // ------------------------------------------------------------------ render
  const rows = useMemo(() => {
    type Row =
      | { kind: "day"; key: string; label: string }
      | { kind: "message"; key: string; message: ChatMessage };

    const output: Row[] = [];
    let lastDay = "";

    for (const message of messages) {
      const day = new Date(message.created_at).toDateString();
      if (day !== lastDay) {
        lastDay = day;
        output.push({ kind: "day", key: `day-${day}`, label: formatDayLabel(message.created_at) });
      }
      output.push({ kind: "message", key: message.id, message });
    }

    return output;
  }, [messages]);

  const statusText = typingName
    ? "typing…"
    : presence === "online"
      ? "online"
      : formatLastSeen(lastSeenAt);

  return (
    <div className="mx-auto flex h-[calc(100dvh-4rem)] w-full max-w-4xl flex-col px-3 pt-3 pb-[4.75rem] sm:px-4 md:pb-4">
      <header className="glass flex items-center justify-between gap-3 rounded-3xl px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative">
            <Avatar url={partner?.avatarUrl} name={partner?.username} size={40} />
            <span
              className={cn(
                "absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-void",
                presence === "online" || typingName ? "presence-dot bg-emerald-400" : "bg-violet-300/35",
              )}
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">
              @{partner?.username ?? "your person"}
            </p>
            <p
              className={cn(
                "truncate text-[11px]",
                typingName ? "text-violet-300" : presence === "online" ? "text-emerald-300/80" : "text-violet-200/40",
              )}
            >
              {statusText}
            </p>
          </div>
        </div>

        <span className="hidden items-center gap-1.5 rounded-full border border-violet-300/15 bg-white/[0.03] px-3 py-1 text-[10px] tracking-[0.16em] text-violet-200/50 uppercase sm:flex">
          <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <rect x="4" y="10" width="16" height="10" rx="2.5" />
            <path d="M8 10V7.5a4 4 0 0 1 8 0V10" />
          </svg>
          Sealed
        </span>
      </header>

      <div className="glass mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl">
        <div
          ref={listRef}
          onScroll={onScroll}
          className="scrollbar-slim flex-1 space-y-3 overflow-y-auto px-3 py-4 sm:px-5"
          role="log"
          aria-live="polite"
          aria-label="Conversation"
        >
          {hasMore ? (
            <div className="flex justify-center pb-1">
              <button
                type="button"
                onClick={loadOlder}
                disabled={loadingOlder}
                className="rounded-full border border-violet-300/15 bg-white/[0.03] px-3.5 py-1.5 text-[11px] text-violet-200/60 transition-colors hover:border-violet-300/30 hover:text-violet-100 disabled:opacity-50"
              >
                {loadingOlder ? "Loading…" : "Load earlier messages"}
              </button>
            </div>
          ) : null}

          {rows.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 py-10 text-center">
              <div className="grid size-14 place-items-center rounded-2xl border border-violet-300/15 bg-violet-500/10 text-xl">
                ✦
              </div>
              <p className="mt-4 text-sm font-medium text-violet-100/80">The room is listening.</p>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-violet-200/40">
                Say the first thing. It stays between the two of you — nobody else can read this.
              </p>
            </div>
          ) : (
            rows.map((row) =>
              row.kind === "day" ? (
                <div key={row.key} className="flex items-center gap-3 py-1">
                  <div className="divider flex-1" />
                  <span className="font-mono text-[10px] tracking-[0.18em] text-violet-200/30 uppercase">
                    {row.label}
                  </span>
                  <div className="divider flex-1" />
                </div>
              ) : (
                <MessageBubble
                  key={row.key}
                  message={row.message}
                  mine={row.message.sender_id === me.id}
                  avatarUrl={partner?.avatarUrl ?? null}
                  senderName={partner?.username ?? null}
                />
              ),
            )
          )}

          {typingName ? (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-2 pl-1 text-[11px] text-violet-200/40"
            >
              <span className="flex items-center gap-1">
                <span className="typing-dot size-1.5 rounded-full bg-violet-300" />
                <span className="typing-dot size-1.5 rounded-full bg-violet-300" style={{ animationDelay: "0.15s" }} />
                <span className="typing-dot size-1.5 rounded-full bg-violet-300" style={{ animationDelay: "0.3s" }} />
              </span>
              {typingName} is typing
            </motion.div>
          ) : null}
        </div>

        <div className="border-t border-violet-300/10 bg-black/25 px-3 py-3 sm:px-4">
          {error ? (
            <p className="mb-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
              {error}
            </p>
          ) : null}

          {showEmoji ? (
            <div className="mb-2 grid grid-cols-10 gap-1 rounded-2xl border border-violet-300/12 bg-black/40 p-2">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setDraft((current) => current + emoji);
                    textareaRef.current?.focus();
                  }}
                  className="grid aspect-square place-items-center rounded-lg text-base transition-colors hover:bg-white/10"
                  aria-label={`Insert ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}

          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={() => setShowEmoji((value) => !value)}
              aria-label="Emoji picker"
              aria-expanded={showEmoji}
              className={cn(
                "grid size-10 shrink-0 place-items-center rounded-full border transition-colors",
                showEmoji
                  ? "border-violet-300/40 bg-violet-500/20 text-violet-100"
                  : "border-violet-300/15 bg-white/[0.03] text-violet-200/60 hover:text-violet-100",
              )}
            >
              <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                <circle cx="12" cy="12" r="9" />
                <path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01" strokeLinecap="round" />
              </svg>
            </button>

            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                announceTyping();
                const element = event.currentTarget;
                element.style.height = "auto";
                element.style.height = `${Math.min(element.scrollHeight, 132)}px`;
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
              rows={1}
              maxLength={4000}
              placeholder="Only they will read this…"
              aria-label="Message"
              className="max-h-[132px] min-h-10 flex-1 resize-none rounded-2xl border border-violet-300/15 bg-black/30 px-3.5 py-2.5 text-[14.5px] text-violet-50 placeholder:text-violet-200/30 focus:border-violet-300/40 focus:outline-none"
            />

            <button
              type="button"
              onClick={() => void send()}
              disabled={!draft.trim() || sending}
              aria-label="Send message"
              className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-500 text-white shadow-[0_10px_24px_-12px_rgba(139,92,246,0.9)] transition-all hover:brightness-110 disabled:opacity-40"
            >
              {sending ? (
                <Spinner />
              ) : (
                <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden>
                  <path d="M4.5 12 20 5l-6 15-3.2-6.2L4.5 12Z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>
          </div>

          <p className="mt-2 hidden text-center text-[10px] text-violet-200/25 md:block">
            Enter to send · Shift + Enter for a new line · text only
          </p>
        </div>
      </div>
    </div>
  );
}
