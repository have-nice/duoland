import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/login-form";
import { ConfigNotice } from "@/components/config-notice";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in · DUOLAND" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const error = typeof params.error === "string" ? params.error : undefined;

  if (!isSupabaseConfigured) return <ConfigNotice />;

  return <LoginForm next={next} initialError={error} />;
}
