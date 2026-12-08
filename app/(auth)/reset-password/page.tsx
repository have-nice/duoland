import type { Metadata } from "next";
import Link from "next/link";

import { ResetPasswordForm } from "@/components/auth/password-forms";
import { ConfigNotice } from "@/components/config-notice";
import { FormMessage } from "@/components/ui/field";
import { getAuthContext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "New password · DUOLAND" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  if (!isSupabaseConfigured) return <ConfigNotice />;

  // Supabase recovery links create a session; without one the link is stale.
  const context = await getAuthContext();

  if (!context) {
    return (
      <div className="glass halo space-y-4 rounded-3xl p-7 sm:p-8">
        <h1 className="text-2xl font-semibold text-white">This link has expired</h1>
        <FormMessage tone="error">
          Password reset links can only be used once. Request a fresh one to continue.
        </FormMessage>
        <Link
          href="/forgot-password"
          className="inline-block text-sm text-violet-300/90 hover:text-violet-200"
        >
          Request a new link →
        </Link>
      </div>
    );
  }

  return <ResetPasswordForm />;
}
