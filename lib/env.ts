/**
 * Supabase public configuration.
 *
 * Only the URL and the anon (public) key belong in the browser. The service
 * role key is never used by this project.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabaseConfig = { url, anonKey };

/** Throws a descriptive error instead of failing with a cryptic fetch error. */
export function requireSupabaseConfig() {
  if (!isSupabaseConfigured) {
    throw new Error(
      "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local (see README).",
    );
  }
  return supabaseConfig;
}
