import type { Metadata } from "next";

import { ForgotPasswordForm } from "@/components/auth/password-forms";
import { ConfigNotice } from "@/components/config-notice";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Reset password · DUOLAND" };
export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage() {
  if (!isSupabaseConfigured) return <ConfigNotice />;
  return <ForgotPasswordForm />;
}
