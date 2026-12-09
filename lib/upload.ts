"use client";

import { requireSupabaseConfig } from "@/lib/env";
import { STORAGE_BUCKET } from "@/lib/images";

export type UploadProgress = {
  onProgress?: (percent: number) => void;
};

export type UploadTask = {
  promise: Promise<void>;
  cancel: () => void;
};

/**
 * Upload one image straight to Supabase Storage with real progress events.
 *
 * `supabase.storage.upload()` uses fetch and cannot report progress or be
 * cancelled mid-flight, so this uses XMLHttpRequest against the same Storage
 * REST endpoint. Authorisation is unchanged: the caller's access token plus
 * the anon key, and the bucket's RLS policies decide what is allowed.
 */
export function uploadImage(
  input: {
    accessToken: string;
    path: string;
    file: File;
  } & UploadProgress,
): UploadTask {
  const { url, anonKey } = requireSupabaseConfig();
  const xhr = new XMLHttpRequest();
  const encodedPath = input.path.split("/").map(encodeURIComponent).join("/");

  const promise = new Promise<void>((resolve, reject) => {
    xhr.open("POST", `${url}/storage/v1/object/${STORAGE_BUCKET}/${encodedPath}`);
    xhr.setRequestHeader("authorization", `Bearer ${input.accessToken}`);
    xhr.setRequestHeader("apikey", anonKey);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("cache-control", "3600");

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      input.onProgress?.(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        input.onProgress?.(100);
        resolve();
        return;
      }

      let message = `Upload failed (${xhr.status}).`;
      try {
        const body = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        message = body.message ?? body.error ?? message;
      } catch {
        // Non-JSON error body: keep the status message.
      }
      if (xhr.status === 413) message = "That image is too large for the server.";
      if (xhr.status === 403 || xhr.status === 401) message = "You cannot upload to this world.";
      reject(new Error(message));
    };

    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));

    xhr.send(input.file);
  });

  return {
    promise,
    cancel: () => xhr.abort(),
  };
}

/** Remove an object we uploaded but will never reference (cancel / failure). */
export async function removeUploadedImage(
  supabase: { storage: { from: (bucket: string) => { remove: (paths: string[]) => Promise<unknown> } } },
  path: string,
): Promise<void> {
  try {
    await supabase.storage.from(STORAGE_BUCKET).remove([path]);
  } catch {
    // Best effort: an orphan object is harmless and the message row is absent.
  }
}
