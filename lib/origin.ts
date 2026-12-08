import { headers } from "next/headers";

/**
 * Public origin used for auth e-mail redirects.
 * Prefer an explicit NEXT_PUBLIC_SITE_URL in production; fall back to the
 * request headers locally and on Vercel previews.
 */
export async function getOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");

  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");

  if (!host) return "http://localhost:3000";
  return `${proto}://${host}`;
}
