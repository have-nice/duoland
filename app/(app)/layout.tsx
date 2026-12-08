import { ConfigNotice } from "@/components/config-notice";
import { AppShell } from "@/components/layout/app-shell";
import { getSignedAvatarUrl, requireAuth } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function PrivateLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center px-5 py-12">
        <ConfigNotice />
      </main>
    );
  }

  const { supabase, user, profile } = await requireAuth();
  const avatarUrl = await getSignedAvatarUrl(supabase, profile?.avatar_path);

  return (
    <AppShell
      profile={{ username: profile?.username ?? null, avatarUrl }}
      email={user.email}
    >
      {children}
    </AppShell>
  );
}
