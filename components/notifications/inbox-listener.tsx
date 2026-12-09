"use client";

import { useEffect, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";

import { notifyMessage } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/client";
import { useInbox } from "@/store/inbox";

type MessageRow = {
  id: string;
  sender_id: string;
  body: string;
  kind?: string;
  storage_path?: string | null;
};

/**
 * Keeps the unread badge and the browser notification in sync on every private
 * page (not only inside /chat). The badge value is re-read from the database
 * after each change, so a second device reading the conversation also clears
 * it here and no double counting is possible.
 */
export function InboxListener({
  spaceId,
  meId,
  partnerName,
  initialUnread,
}: {
  spaceId: string;
  meId: string;
  partnerName: string | null;
  initialUnread: number;
}) {
  const supabase = useMemo(() => createClient(), []);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    useInbox.getState().setUnread(initialUnread);
  }, [initialUnread]);

  useEffect(() => {
    let active = true;

    const refreshUnread = async () => {
      const { count } = await supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("space_id", spaceId)
        .neq("sender_id", meId)
        .is("read_at", null);
      if (active && typeof count === "number") useInbox.getState().setUnread(count);
    };

    void refreshUnread();

    const channel = supabase
      .channel(`inbox:${spaceId}`, { config: { private: true } })
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `space_id=eq.${spaceId}` },
        (payload) => {
          const message = payload.new as MessageRow;
          if (message.sender_id === meId) return;

          void refreshUnread();

          if (pathname.startsWith("/chat")) return; // the open room marks it read

          const preview =
            message.kind === "image"
              ? "sent a photo"
              : (message.body ?? "").slice(0, 140) || "sent a message";

          notifyMessage({
            id: message.id,
            title: partnerName ? `@${partnerName}` : "New message in DUOLAND",
            body: preview,
            onClick: () => {
              if (window.location.pathname !== "/chat") router.push("/chat");
            },
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages", filter: `space_id=eq.${spaceId}` },
        () => {
          void refreshUnread();
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, spaceId, meId, partnerName, pathname, router]);

  // Tab title badge: "(2) Chat · DUOLAND" while there is something unread.
  const unread = useInbox((state) => state.unread);
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, "");
    document.title = unread > 0 ? `(${unread}) ${base}` : base;
  }, [unread, pathname]);

  return null;
}
