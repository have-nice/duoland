"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuth } from "@/lib/auth";

import {
  firstIssue,
  inviteCodeSchema,
  type FormState,
} from "@/lib/validation";

const MEMBERSHIP_ERRORS: Record<string, string> = {
  ALREADY_IN_SPACE: "You already belong to a DUOLAND world.",
  INVALID_CODE: "That invitation code does not exist.",
  CODE_ALREADY_USED: "Someone already used that invitation. A world holds two people.",
  CODE_EXPIRED: "That invitation expired. Ask your person for a fresh code.",
  SPACE_FULL: "That world is already full.",
  TOO_MANY_ATTEMPTS: "Too many attempts. Wait a few minutes before trying again.",
  USERNAME_REQUIRED: "Choose your username first.",
  NOT_SPACE_OWNER: "Only the person who created the world can refresh the invite.",
  INVITE_GENERATION_FAILED: "Could not generate an invitation. Try again.",
  UNAUTHENTICATED: "Your session expired. Sign in again.",
};

function explain(message: string): string {
  const key = Object.keys(MEMBERSHIP_ERRORS).find((code) => message.includes(code));
  return key ? MEMBERSHIP_ERRORS[key] : "Something went wrong. Please try again.";
}

type RpcResult = { ok: boolean; error?: string; space_id?: string };

export async function createSpaceAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  const { supabase } = await requireAuth();

  const { error } = await supabase.rpc("create_space");
  if (error) return { error: explain(error.message) };

  revalidatePath("/setup");
  revalidatePath("/dashboard");
  return { success: "World created. Now send the invitation to your person." };
}

export async function joinSpaceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = inviteCodeSchema.safeParse(formData.get("code"));
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const { supabase } = await requireAuth();

  const { data, error } = await supabase.rpc("join_space", { p_code: parsed.data });
  if (error) return { error: explain(error.message) };

  const result = data as RpcResult | null;
  if (!result?.ok) return { error: explain(result?.error ?? "JOIN_FAILED") };

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function rotateInviteAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  const { supabase } = await requireAuth();

  const { error } = await supabase.rpc("rotate_invite");
  if (error) return { error: explain(error.message) };

  revalidatePath("/setup");
  revalidatePath("/dashboard");
  return { success: "New invitation generated. The old one no longer works." };
}
