"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

import { SIGNED_URL_TTL_SECONDS, STORAGE_BUCKET } from "@/lib/images";

/** Sign many object paths in one request. Returns path -> signed URL. */
export async function signImagePaths(
  supabase: SupabaseClient,
  paths: string[],
): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return {};

  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS);

  if (error || !data) return {};

  const map: Record<string, string> = {};
  for (const item of data) {
    if (item.path && item.signedUrl) map[item.path] = item.signedUrl;
  }
  return map;
}

/** Append Storage's download flag so the browser saves instead of opening. */
export function withDownload(url: string, fileName: string): string {
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}download=${encodeURIComponent(fileName)}`;
}
