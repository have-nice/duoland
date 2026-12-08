"use server";

import { revalidatePath } from "next/cache";

import { requireAuth } from "@/lib/auth";
import { firstIssue, usernameSchema, type FormState } from "@/lib/validation";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const AVATAR_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export async function saveProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireAuth();

  const username = usernameSchema.safeParse(formData.get("username"));
  if (!username.success) return { error: firstIssue(username.error) };

  const avatar = formData.get("avatar");
  let avatarPath: string | undefined;

  if (avatar instanceof File && avatar.size > 0) {
    if (!AVATAR_TYPES[avatar.type]) {
      return { error: "Use a PNG, JPEG or WebP image." };
    }
    if (avatar.size > MAX_AVATAR_BYTES) {
      return { error: "Keep the image under 2 MB." };
    }

    const path = `${user.id}/avatar.${AVATAR_TYPES[avatar.type]}`;
    const { error: uploadError } = await supabase.storage.from("avatars").upload(path, avatar, {
      contentType: avatar.type,
      upsert: true,
    });

    if (uploadError) {
      return { error: "Upload failed. Check the avatars bucket and its policies." };
    }
    avatarPath = path;
  }

  const update: { username: string; avatar_path?: string } = { username: username.data };
  if (avatarPath) update.avatar_path = avatarPath;

  const { error } = await supabase.from("profiles").update(update).eq("id", user.id);

  if (error) {
    if (error.code === "23505") return { error: "That username is already taken." };
    return { error: "Could not save your profile. Please try again." };
  }

  revalidatePath("/profile");
  revalidatePath("/setup");
  revalidatePath("/dashboard");
  revalidatePath("/chat");

  return { success: "Profile updated." };
}
