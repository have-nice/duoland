/**
 * Image rules for chat attachments.
 *
 * The same limits are enforced three times: in the client (fast feedback), in
 * the server action (message row) and in Storage (bucket mime types + 10 MiB
 * size limit).
 */

export const MAX_IMAGE_MB = Number(process.env.NEXT_PUBLIC_MAX_IMAGE_MB ?? 10) || 10;
export const MAX_IMAGE_BYTES = MAX_IMAGE_MB * 1024 * 1024;

export const IMAGE_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const IMAGE_ACCEPT = Object.keys(IMAGE_MIME).join(",");

export const STORAGE_BUCKET = "chat-images";

/** Signed URLs are short lived; the viewer re-signs on demand if one expires. */
export const SIGNED_URL_TTL_SECONDS = 900;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

/** Filesystem-safe, short, still recognisable file name. */
export function safeFileName(original: string, mime: string): string {
  const fallbackExt = IMAGE_MIME[mime] ?? "jpg";
  const base = (original.split(/[\\/]/).pop() ?? "")
    .replace(/\.[^.]+$/, "")
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const ext = (original.match(/\.([A-Za-z0-9]+)$/)?.[1] ?? fallbackExt).toLowerCase();
  return `${base || "image"}.${ext}`;
}

export function imagePath(spaceId: string, messageId: string, fileName: string): string {
  return `${spaceId}/${messageId}/${fileName}`;
}

export type ImageValidation = { ok: true; file: File } | { ok: false; error: string };

/**
 * Client-side gate. `file.type` can be empty on some browsers, so when the
 * type is missing we fall back to the extension — Storage still rejects a bad
 * mime type, so this is convenience, not the security boundary.
 */
export function validateImageFile(file: File): ImageValidation {
  const extension = (file.name.match(/\.([A-Za-z0-9]+)$/)?.[1] ?? "").toLowerCase();
  const extensionMime: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
  };
  const mime = file.type || extensionMime[extension] || "";

  if (!IMAGE_MIME[mime]) {
    return { ok: false, error: "Only JPG, PNG, WebP and GIF images can be sent." };
  }
  if (file.size === 0) {
    return { ok: false, error: "That file is empty." };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: `Images must be ${MAX_IMAGE_MB} MB or smaller.` };
  }
  return { ok: true, file };
}

export function isImageMessage(message: {
  kind?: string;
  storage_path?: string | null;
}): boolean {
  return message.kind === "image" && Boolean(message.storage_path);
}
