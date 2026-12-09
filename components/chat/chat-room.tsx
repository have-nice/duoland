"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { loadOlderMessagesAction, sendImageMessageAction, sendMessageAction } from "@/app/chat/actions";
import { EmojiPicker } from "@/components/chat/emoji-picker";
import { ImageViewer } from "@/components/chat/image-viewer";
import { MessageBubble, type ImageStatus } from "@/components/chat/message-bubble";
import { Avatar } from "@/components/ui/avatar";
import { Spinner } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatDayLabel, formatLastSeen } from "@/lib/format";
import {
  imagePath,
  IMAGE_ACCEPT,
  MAX_IMAGE_MB,
  safeFileName,
  STORAGE_BUCKET,
  validateImageFile,
} from "@/lib/images";
import { signImagePaths } from "@/lib/signed-images";
import { createClient } from "@/lib/supabase/client";
import type { ChatMessage, MemberView } from "@/lib/types";
import { uploadImage } from "@/lib/upload";
import { useInbox } from "@/store/inbox";
import { createChatStore, useChatStore } from "@/store/chat";

type PendingImage = {
  file: File;
  name: string;
  mime: string;
  previewUrl: string;
};

type UploadState = { progress: number; cancel: () => void };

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
  const [info, setInfo] = useState<string | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);
  // The button the picker is anchored to (state, not a ref: it is read while
  // rendering the portal's position).
  const [emojiAnchor, setEmojiAnchor] = useState<HTMLElement | null>(null);

  const [pending, setPending] = useState<PendingImage | null>(null);
  const [upload, setUpload] = useState<UploadState | null>(null);
  const [dragging, setDragging] = useState(false);
  const [newBelow, setNewBelow] = useState(0);

  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [imageErrors, setImageErrors] = useState<Record<string, true>>({});
  const [viewer, setViewer] = useState<{ url: string; name: string; bytes: number | null } | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const stickRef = useRef(true);
  const lastTypingSent = useRef(0);
  // Paths already requested or resolved inside the signing effect (never read
  // during render, only while syncing with Storage).
  const requestedRef = useRef<Set<string>>(new Set());

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "auto") => {
    const element = listRef.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior });
  }, []);

  const markRead = useCallback(async () => {
    const { error: readError } = await supabase.rpc("mark_messages_read", { p_space_id: spaceId });
    if (!readError) useInbox.getState().clear();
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

        if (!stickRef.current && message.sender_id !== me.id) setNewBelow((count) => count + 1);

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

  // Opening the conversation clears the badge.
  useEffect(() => {
    useInbox.getState().clear();
    void markRead();
  }, [markRead]);

  // Re-read receipts when the tab becomes visible again.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") void markRead();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [markRead]);

  // -------------------------------------------------- signed image URLs
  const imagePaths = useMemo(
    () =>
      messages
        .filter((message) => message.kind === "image" && message.storage_path)
        .map((message) => message.storage_path as string),
    [messages],
  );

  useEffect(() => {
    const requested = requestedRef.current;
    const missing = [...new Set(imagePaths)].filter((path) => !requested.has(path));
    if (missing.length === 0) return;

    for (const path of missing) requested.add(path);

    void signImagePaths(supabase, missing).then((map) => {
      if (Object.keys(map).length > 0) {
        setImageUrls((previous) => ({ ...previous, ...map }));
      } else {
        for (const path of missing) requested.delete(path);
        setImageErrors((previous) => {
          const next = { ...previous };
          for (const path of missing) next[path] = true;
          return next;
        });
      }
    });
  }, [imagePaths, supabase]);

  const retryImage = useCallback(
    (path: string) => {
      setImageErrors((previous) => {
        const next = { ...previous };
        delete next[path];
        return next;
      });
      void signImagePaths(supabase, [path]).then((map) => {
        if (map[path]) setImageUrls((previous) => ({ ...previous, [path]: map[path] }));
      });
    },
    [supabase],
  );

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
    if (stickRef.current) setNewBelow(0);
  };

  // ------------------------------------------------------------------ actions
  const send = async () => {
    const body = draft.trim();
    if (!body || sending || upload) return;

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
    setNewBelow(0);
    requestAnimationFrame(() => scrollToBottom("smooth"));
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.focus();
    }
  };

  const chooseFile = (file: File | null | undefined) => {
    setInfo(null);
    if (!file) return;

    const checked = validateImageFile(file);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }

    setError(null);
    setPending((previous) => {
      if (previous) URL.revokeObjectURL(previous.previewUrl);
      return {
        file,
        name: safeFileName(file.name, file.type),
        mime: file.type || "",
        previewUrl: URL.createObjectURL(file),
      };
    });
  };

  const clearPending = () => {
    setPending((previous) => {
      if (previous) URL.revokeObjectURL(previous.previewUrl);
      return null;
    });
    setInfo(null);
  };

  const cancelUpload = () => {
    upload?.cancel();
    setUpload(null);
    setInfo("Upload cancelled.");
  };

  const sendImage = async () => {
    if (!pending || upload) return;

    setError(null);
    setInfo(null);

    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      setError("Your session expired. Sign in again.");
      return;
    }

    const messageId = crypto.randomUUID();
    const path = imagePath(spaceId, messageId, pending.name);
    const task = uploadImage({
      accessToken: session.access_token,
      path,
      file: pending.file,
      onProgress: (progress) => setUpload((current) => (current ? { ...current, progress } : current)),
    });
    setUpload({ progress: 0, cancel: task.cancel });

    try {
      await task.promise;
    } catch (uploadError) {
      setUpload(null);
      if (uploadError instanceof DOMException && uploadError.name === "AbortError") {
        setInfo("Upload cancelled. Your photo was not sent.");
      } else {
        setError(
          uploadError instanceof Error
            ? `${uploadError.message} Try again.`
            : "The photo could not be uploaded. Try again.",
        );
      }
      return;
    }

    const result = await sendImageMessageAction(spaceId, {
      id: messageId,
      path,
      name: pending.name,
      mime: pending.mime || pending.file.type,
      bytes: pending.file.size,
    });

    setUpload(null);

    if (!result.ok) {
      setError(result.error);
      // The row was rejected: drop the object so nothing is orphaned.
      void supabase.storage.from(STORAGE_BUCKET).remove([path]);
      return;
    }

    store.getState().addMessage(result.message);
    clearPending();
    stickRef.current = true;
    setNewBelow(0);
    requestAnimationFrame(() => scrollToBottom("smooth"));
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

  const imageStatus = (path: string): ImageStatus =>
    imageErrors[path] ? "error" : imageUrls[path] ? "ready" : "loading";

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

      <div
        className="glass relative mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl"
        onDragOver={(event) => {
          event.preventDefault();
          if (!dragging) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer?.files?.[0];
          chooseFile(file);
        }}
      >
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
                Say the first thing, or send a photo. It stays between the two of you — nobody else
                can read this.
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
                  imageUrl={row.message.storage_path ? imageUrls[row.message.storage_path] : null}
                  imageStatus={
                    row.message.storage_path ? imageStatus(row.message.storage_path) : undefined
                  }
                  onOpenImage={
                    row.message.storage_path && imageUrls[row.message.storage_path]
                      ? () =>
                          setViewer({
                            url: imageUrls[row.message.storage_path as string],
                            name: row.message.attachment_name ?? "photo",
                            bytes: row.message.attachment_bytes,
                          })
                      : undefined
                  }
                  onRetryImage={
                    row.message.storage_path
                      ? () => retryImage(row.message.storage_path as string)
                      : undefined
                  }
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

        {newBelow > 0 ? (
          <button
            type="button"
            onClick={() => {
              stickRef.current = true;
              setNewBelow(0);
              scrollToBottom("smooth");
            }}
            className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-3.5 py-1.5 text-[11px] font-medium text-white shadow-[0_10px_24px_-12px_rgba(139,92,246,0.9)]"
          >
            {newBelow} new {newBelow === 1 ? "message" : "messages"} ↓
          </button>
        ) : null}

        {dragging ? (
          <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-violet-300/45 bg-violet-950/60 backdrop-blur-sm">
            <div className="text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-2xl border border-violet-300/25 bg-violet-500/15 text-xl">
                🖼️
              </div>
              <p className="mt-3 text-sm font-medium text-violet-50">Drop the photo to send</p>
              <p className="mt-1 text-[11px] text-violet-200/50">
                JPG, PNG, WebP or GIF · up to {MAX_IMAGE_MB} MB
              </p>
            </div>
          </div>
        ) : null}

        <div className="border-t border-violet-300/10 bg-black/25 px-3 py-3 sm:px-4">
          {error ? (
            <p className="mb-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
              {error}
            </p>
          ) : null}

          {info ? (
            <p className="mb-2 rounded-xl border border-violet-300/20 bg-violet-500/10 px-3 py-2 text-[11px] text-violet-100">
              {info}
            </p>
          ) : null}

          {pending ? (
            <div className="mb-2 flex items-center gap-3 rounded-2xl border border-violet-300/15 bg-black/40 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pending.previewUrl}
                alt="Selected photo preview"
                className="size-14 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-violet-50">{pending.name}</p>
                <p className="text-[10px] text-violet-200/45">
                  {upload ? `Uploading ${upload.progress}%` : `${(pending.file.size / 1024 / 1024).toFixed(1)} MB · ready`}
                </p>
                {upload ? (
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-[width] duration-200"
                      style={{ width: `${Math.max(4, upload.progress)}%` }}
                      role="progressbar"
                      aria-valuenow={upload.progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Upload progress"
                    />
                  </div>
                ) : null}
              </div>

              {upload ? (
                <button
                  type="button"
                  onClick={cancelUpload}
                  className="shrink-0 rounded-full border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-200"
                >
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void sendImage()}
                  className="shrink-0 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-3.5 py-1.5 text-[11px] font-medium text-white"
                >
                  Send
                </button>
              )}

              <button
                type="button"
                onClick={clearPending}
                aria-label="Remove photo"
                className="grid size-7 shrink-0 place-items-center rounded-full text-violet-200/50 transition-colors hover:bg-white/10 hover:text-violet-100"
              >
                <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          ) : null}

          <div className="relative flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept={IMAGE_ACCEPT}
              className="hidden"
              onChange={(event) => {
                chooseFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach a photo"
              title="Attach a photo"
              className="grid size-10 shrink-0 place-items-center rounded-full border border-violet-300/15 bg-white/[0.03] text-violet-200/60 transition-colors hover:border-violet-300/30 hover:text-violet-100"
            >
              <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                <path d="M12 5v14M5 12h14" strokeLinecap="round" />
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
              onPaste={(event) => {
                const file = Array.from(event.clipboardData?.files ?? [])[0];
                if (file) {
                  event.preventDefault();
                  chooseFile(file);
                }
              }}
              rows={1}
              maxLength={4000}
              placeholder="Only they will read this…"
              aria-label="Message"
              className="max-h-[132px] min-h-10 flex-1 resize-none rounded-2xl border border-violet-300/15 bg-black/30 px-3.5 py-2.5 text-[14.5px] text-violet-50 placeholder:text-violet-200/30 focus:border-violet-300/40 focus:outline-none"
            />

            <div className="relative">
              {showEmoji ? (
                <EmojiPicker
                  anchor={emojiAnchor}
                  onPick={(char) => {
                    setDraft((current) => current + char);
                    textareaRef.current?.focus();
                  }}
                  onClose={() => setShowEmoji(false)}
                />
              ) : null}

              <button
                type="button"
                onClick={(event) => {
                  setEmojiAnchor(event.currentTarget);
                  setShowEmoji((value) => !value);
                }}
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
            </div>

            <button
              type="button"
              onClick={() => void send()}
              disabled={!draft.trim() || sending || Boolean(upload)}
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
            Enter to send · Shift + Enter for a new line · drop or paste a photo to share it
          </p>
        </div>
      </div>

      <AnimatePresence>
        {viewer ? (
          <ImageViewer
            url={viewer.url}
            fileName={viewer.name}
            bytes={viewer.bytes}
            onClose={() => setViewer(null)}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
