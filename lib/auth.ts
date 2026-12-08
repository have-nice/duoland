
import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Invitation, MemberView, Profile, Space, SpaceContext } from "@/lib/types";

export type AuthContext = {
  supabase: SupabaseClient;
  user: { id: string; email: string | null };
  profile: Profile | null;
};

/** Returns the signed-in user (verified with Supabase), or null. */
export async function getAuthContext(): Promise<AuthContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, avatar_path, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  return {
    supabase,
    user: { id: user.id, email: user.email ?? null },
    profile: (profile as Profile | null) ?? null,
  };
}

/** Server-side guard for every private page and action. */
export async function requireAuth(): Promise<AuthContext> {
  // Without credentials there is no world to protect: send people to the
  // landing page, which explains exactly what is missing.
  if (!isSupabaseConfigured) redirect("/");

  const context = await getAuthContext();
  if (!context) redirect("/login");
  return context;
}

export async function signedAvatarUrls(
  supabase: SupabaseClient,
  paths: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  const map = new Map<string, string>();
  if (unique.length === 0) return map;

  const { data } = await supabase.storage.from("avatars").createSignedUrls(unique, 60 * 60 * 24);
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
  }
  return map;
}

export async function getSignedAvatarUrl(
  supabase: SupabaseClient,
  path: string | null | undefined,
): Promise<string | null> {
  if (!path) return null;
  const map = await signedAvatarUrls(supabase, [path]);
  return map.get(path) ?? null;
}

/** Loads the current user's space, both members and the open invitation. */
export async function getSpaceContext(
  supabase: SupabaseClient,
  userId: string,
): Promise<SpaceContext | null> {
  const { data: membership } = await supabase
    .from("space_members")
    .select("space_id, user_id, role, joined_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (!membership) return null;

  const spaceId = membership.space_id as string;

  const [{ data: space }, { data: memberRows }, { data: invitation }] = await Promise.all([
    supabase.from("spaces").select("id, created_by, member_count, created_at").eq("id", spaceId).maybeSingle(),
    supabase
      .from("space_members")
      .select("space_id, user_id, role, joined_at")
      .eq("space_id", spaceId)
      .order("joined_at", { ascending: true }),
    supabase
      .from("invitations")
      .select("id, space_id, code, created_at, expires_at, used_at, used_by")
      .eq("space_id", spaceId)
      .is("used_at", null)
      .maybeSingle(),
  ]);

  if (!space) return null;

  const rows = memberRows ?? [];
  const { data: profileRows } = await supabase
    .from("profiles")
    .select("id, username, avatar_path")
    .in("id", rows.map((row) => row.user_id));

  const avatars = await signedAvatarUrls(
    supabase,
    (profileRows ?? []).map((row) => row.avatar_path).filter((path): path is string => Boolean(path)),
  );

  const members: MemberView[] = rows.map((row) => {
    const profile = (profileRows ?? []).find((item) => item.id === row.user_id);
    return {
      id: row.user_id,
      username: profile?.username ?? null,
      avatarUrl: profile?.avatar_path ? (avatars.get(profile.avatar_path) ?? null) : null,
      role: row.role as "owner" | "partner",
      joinedAt: row.joined_at,
    };
  });

  const me = members.find((member) => member.id === userId);
  if (!me) return null;

  const activeInvite = (invitation as Invitation | null) ?? null;
  const full = (space as Space).member_count >= 2 && members.length >= 2;

  return {
    space: space as Space,
    members,
    partner: full ? (members.find((member) => member.id !== userId) ?? null) : null,
    me,
    invitation: full ? null : activeInvite,
    isActive: full,
  };
}

/** Guard for pages that require a completed DUOLAND connection (chat). */
export async function requireSpace(): Promise<AuthContext & { space: SpaceContext }> {
  const context = await requireAuth();
  const space = await getSpaceContext(context.supabase, context.user.id);
  if (!space) redirect("/setup");
  if (!space.isActive) redirect("/setup?waiting=1");
  return { ...context, space };
}
