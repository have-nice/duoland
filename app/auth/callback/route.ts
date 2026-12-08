import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/validation";

/**
 * Supabase auth redirect target.
 * Supports the PKCE `code` flow (email links, password recovery) and the
 * `token_hash` OTP flow.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(searchParams.get("next")) ?? "/dashboard";

  const failure = new URL("/login", origin);
  failure.searchParams.set("error", "That link is invalid or has expired. Request a new one.");
  failure.searchParams.set("next", next);

  if (!code && !(tokenHash && type)) {
    return NextResponse.redirect(failure);
  }

  const supabase = await createClient();

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: type! });

  if (error) {
    failure.searchParams.set("error", "That link is invalid or has expired. Request a new one.");
    return NextResponse.redirect(failure);
  }

  return NextResponse.redirect(new URL(next, origin));
}
