import type { Metadata } from "next";

import { RegisterForm } from "@/components/auth/register-form";
import { ConfigNotice } from "@/components/config-notice";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Create your world · DUOLAND" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  if (!isSupabaseConfigured) return <ConfigNotice />;

  const params = await searchParams;
  const next = typeof params.next === "string" && params.next.startsWith("/") ? params.next : undefined;

  return <RegisterForm next={next} />;
}
