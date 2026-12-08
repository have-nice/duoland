import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { requireSupabaseConfig } from "@/lib/env";

let browserClient: SupabaseClient | null = null;

/**
 * Browser Supabase client (RLS enforced with the signed-in user's JWT).
 * Only the public anon key is used here.
 */
export function createClient(): SupabaseClient {
  if (browserClient) return browserClient;
  const { url, anonKey } = requireSupabaseConfig();
  browserClient = createBrowserClient(url, anonKey);
  return browserClient;
}
