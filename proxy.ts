import { NextResponse, type NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/session";

export async function proxy(request: NextRequest) {
  try {
    return await updateSession(request);
  } catch {
    // A Supabase outage must not take the whole site down.
    return NextResponse.next({ request });
  }
}

export const config = {
  matcher: [
    // everything except static assets and images
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
