import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

import { requireSupabaseConfig } from "@/lib/env";

/**
 * Server Supabase client bound to the request cookies.
 * Auth is re-validated with `auth.getUser()` (never trusted from the cookie
 * alone) by `lib/auth.ts`.
 */
export async function createClient(): Promise<SupabaseClient> {
  const { url, anonKey } = requireSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component render: cookies are read-only here.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}
