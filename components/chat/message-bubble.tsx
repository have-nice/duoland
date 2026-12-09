"use client";

import { ImageMessage } from "@/components/chat/image-message";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import type { ChatMessage } from "@/lib/types";

function Ticks({ message }: { message: ChatMessage }) {
  if (message.read_at) {
    return (
      <svg viewBox="0 0 24 24" className="size-3.5 text-sky-300" fill="none" stroke="currentColor" strokeWidth="2" aria-label="Read">
        <path d="m2 13 4 4L15 8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="m11 15 2 2L22 8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (message.delivered_at) {
    return (
      <svg viewBox="0 0 24 24" className="size-3.5 text-violet-200/60" fill="none" stroke="currentColor" strokeWidth="2" aria-label="Delivered">
        <path d="m2 13 4 4L15 8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="m11 15 2 2L22 8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="size-3.5 text-violet-200/35" fill="none" stroke="currentColor" strokeWidth="2" aria-label="Sent">
      <path d="m4 13 5 5L20 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export type ImageStatus = "loading" | "ready" | "error";

export function MessageBubble({
  message,
  mine,
  avatarUrl,
  senderName,
  imageUrl,
  imageStatus,
  onOpenImage,
  onRetryImage,
}: {
  message: ChatMessage;
  mine: boolean;
  avatarUrl: string | null;
  senderName: string | null;
  imageUrl?: string | null;
  imageStatus?: ImageStatus;
  onOpenImage?: () => void;
  onRetryImage?: () => void;
}) {
  const isImage = message.kind === "image" && Boolean(message.storage_path);

  return (
    <div className={cn("bubble-enter flex w-full gap-2", mine ? "justify-end" : "justify-start")}>
      {!mine ? (
        <div className="mt-auto shrink-0">
          <Avatar url={avatarUrl} name={senderName} size={26} ring={false} />
        </div>
      ) : null}

      <div className={cn("flex max-w-[86%] flex-col gap-1 sm:max-w-[76%]", mine ? "items-end" : "items-start")}>
        {isImage ? (
          <div
            className={cn(
              "rounded-2xl p-1",
              mine
                ? "rounded-br-md bg-gradient-to-br from-violet-500/70 via-purple-600/60 to-fuchsia-600/55 shadow-[0_12px_28px_-16px_rgba(139,92,246,0.9)]"
                : "rounded-bl-md border border-violet-300/12 bg-white/[0.045]",
            )}
          >
            <ImageMessage
              url={imageUrl ?? null}
              fileName={message.attachment_name ?? "photo"}
              bytes={message.attachment_bytes}
              status={imageStatus ?? "loading"}
              onOpen={() => onOpenImage?.()}
              onRetry={() => onRetryImage?.()}
              mine={mine}
            />
          </div>
        ) : (
          <div
            className={cn(
              "rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed break-words whitespace-pre-wrap",
              mine
                ? "rounded-br-md bg-gradient-to-br from-violet-500/90 via-purple-600/90 to-fuchsia-600/80 text-white shadow-[0_12px_28px_-16px_rgba(139,92,246,0.9)]"
                : "rounded-bl-md border border-violet-300/12 bg-white/[0.055] text-violet-50",
            )}
          >
            {message.body}
          </div>
        )}

        <div className="flex items-center gap-1.5 px-1 text-[10px] text-violet-200/35">
          <time dateTime={message.created_at} suppressHydrationWarning>
            {formatTime(message.created_at)}
          </time>
          {mine ? <Ticks message={message} /> : null}
        </div>
      </div>
    </div>
  );
}
