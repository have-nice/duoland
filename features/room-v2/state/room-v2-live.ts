"use client";

/**
 * Live presence for Our Room V2 characters.
 *
 * One channel per room, `room-v2:<spaceId>`: broadcast carries every step of
 * the partner's walk, presence carries who is in the room. When the socket
 * drops, the editor is told to reload the partner's last stored place, and the
 * channel is rebuilt after a short wait instead of freezing silently.
 */
import { createClient } from "@/lib/supabase/client";

import type { Facing } from "./room-v2-characters";
import type { NoteColour, NoteFace } from "./room-v2-notes";
import type { SharedState } from "./room-v2-shared";

/** A note as it travels between the two browsers. */
export type NoteBroadcast = {
  action: "upsert" | "delete";
  id: string;
  authorName?: string;
  body?: string;
  colour?: NoteColour;
  face?: NoteFace;
  cellX?: number;
  cellY?: number;
  revision?: number;
  createdAt?: string;
  updatedAt?: string;
};

export type PartnerSnapshot = {
  userId: string;
  name: string;
  palette: number;
  x: number;
  y: number;
  facing: Facing;
};

export type LiveStatus = "connecting" | "live" | "reconnecting";

type Options = {
  spaceId: string;
  userId: string;
  name: string;
  palette: number;
  /** The other person's latest place, from a broadcast or from presence. */
  onPartner: (snapshot: PartnerSnapshot) => void;
  /** Called when the socket comes back, so the last stored place can be read. */
  onResync: () => void;
  onStatus: (status: LiveStatus) => void;
  /** A note was written or deleted by the other person. */
  onNote: (message: NoteBroadcast) => void;
  /** The room's shared switches changed in the other browser. */
  onShared: (state: SharedState) => void;
};

const RETRY_MS = 4000;

const FACINGS: Facing[] = ["down", "up", "left", "right"];

function asFacing(value: unknown): Facing {
  return FACINGS.includes(value as Facing) ? (value as Facing) : "down";
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export class RoomV2Live {
  private channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private subscribed = false;
  private lastSent = 0;

  constructor(private readonly options: Options) {}

  connect(): void {
    if (this.closed) return;
    const supabase = createClient();
    this.options.onStatus(this.subscribed ? "live" : "connecting");

    const channel = supabase.channel(`room-v2:${this.options.spaceId}`, {
      config: {
        broadcast: { self: false },
        presence: { key: this.options.userId },
      },
    });

    channel.on("broadcast", { event: "note" }, (message) => {
      const payload = message.payload as NoteBroadcast | null;
      if (!payload || !payload.id) return;
      this.options.onNote(payload);
    });

    channel.on("broadcast", { event: "room" }, (message) => {
      const payload = message.payload as { state?: SharedState } | null;
      if (!payload || !payload.state) return;
      this.options.onShared(payload.state);
    });

    channel.on("broadcast", { event: "move" }, (message) => {
      const payload = message.payload as Record<string, unknown> | null;
      if (!payload) return;
      if (payload.userId === this.options.userId) return;
      this.options.onPartner({
        userId: String(payload.userId ?? "partner"),
        name: String(payload.name ?? "Partner"),
        palette: asNumber(payload.palette, 1),
        x: asNumber(payload.x, 8),
        y: asNumber(payload.y, 14),
        facing: asFacing(payload.facing),
      });
    });

    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState() as Record<string, { name?: string; palette?: number; x?: number; y?: number; facing?: string }[]>;
      for (const [userId, entries] of Object.entries(state)) {
        if (userId === this.options.userId) continue;
        const meta = entries[0];
        if (!meta) continue;
        this.options.onPartner({
          userId,
          name: meta.name ?? "Partner",
          palette: asNumber(meta.palette, 1),
          x: asNumber(meta.x, 8),
          y: asNumber(meta.y, 14),
          facing: asFacing(meta.facing),
        });
        break;
      }
    });

    channel.subscribe((status) => {
      if (this.closed) return;
      if (status === "SUBSCRIBED") {
        this.subscribed = true;
        this.options.onStatus("live");
        void channel.track({
          name: this.options.name,
          palette: this.options.palette,
        });
        // Anything missed while the socket was down is in the table.
        this.options.onResync();
        return;
      }
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        this.subscribed = false;
        this.options.onStatus("reconnecting");
        this.scheduleRetry();
      }
    });

    this.channel = channel;
  }

  /** Ten small messages a second while walking; the receiver interpolates. */
  sendMove(x: number, y: number, facing: Facing): void {
    const channel = this.channel;
    if (!channel || !this.subscribed) return;
    const now = Date.now();
    if (now - this.lastSent < 100) return;
    this.lastSent = now;
    void channel.send({
      type: "broadcast",
      event: "move",
      payload: {
        userId: this.options.userId,
        name: this.options.name,
        palette: this.options.palette,
        x: Math.round(x * 100) / 100,
        y: Math.round(y * 100) / 100,
        facing,
      },
    });
  }

  /** A new or edited note, small enough for one broadcast. */
  sendNote(note: NoteBroadcast): void {
    if (!this.channel || !this.subscribed) return;
    void this.channel.send({ type: "broadcast", event: "note", payload: note });
  }

  /** The whole shared switch object after a toggle. */
  sendShared(state: SharedState): void {
    if (!this.channel || !this.subscribed) return;
    void this.channel.send({ type: "broadcast", event: "room", payload: { state } });
  }

  private scheduleRetry(): void {
    if (this.closed || this.retry) return;
    this.retry = setTimeout(() => {
      this.retry = null;
      if (this.closed) return;
      this.dropChannel();
      this.connect();
    }, RETRY_MS);
  }

  private dropChannel(): void {
    const channel = this.channel;
    this.channel = null;
    if (!channel) return;
    try {
      const supabase = createClient();
      void supabase.removeChannel(channel);
    } catch {
      // A half-open socket refuses cleanup; the new channel still works.
    }
  }

  disconnect(): void {
    this.closed = true;
    this.subscribed = false;
    if (this.retry) {
      clearTimeout(this.retry);
      this.retry = null;
    }
    this.dropChannel();
  }
}
