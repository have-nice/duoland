"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getOrigin } from "@/lib/origin";
import { createClient } from "@/lib/supabase/server";
import {
  emailSchema,
  firstIssue,
  passwordSchema,
  safeNext,
  type FormState,
} from "@/lib/validation";

function friendlyAuthError(message: string): string {
  const map: Record<string, string> = {
    "Invalid login credentials": "That email and password do not match.",
    "Email not confirmed": "Confirm your email address first, then sign in.",
    "User already registered": "An account with that email already exists.",
    "Email rate limit exceeded": "Too many emails sent. Wait a minute and try again.",
    "Password should be at least 8 characters": "Use at least 8 characters.",
    "New password should be different from the old password":
      "Choose a password you have not used here before.",
    "Auth session missing!": "That reset link has expired. Request a new one.",
  };
  return map[message] ?? message;
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) return { error: firstIssue(email.error) };

  const password = passwordSchema.safeParse(formData.get("password"));
  if (!password.success) return { error: firstIssue(password.error) };

  if (formData.get("confirm") !== formData.get("password")) {
    return { error: "The two passwords do not match." };
  }

  const next = safeNext(formData.get("next"));
  const destination = next ?? "/setup";

  const supabase = await createClient();
  const origin = await getOrigin();

  const { data, error } = await supabase.auth.signUp({
    email: email.data,
    password: password.data,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(destination)}`,
    },
  });

  if (error) return { error: friendlyAuthError(error.message) };

  // Email confirmation enabled: no session yet.
  if (!data.session) {
    return {
      success: "Your world is reserved. Confirm your email address to continue.",
    };
  }

  revalidatePath("/", "layout");
  redirect(destination);
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) return { error: firstIssue(email.error) };

  const password = passwordSchema.safeParse(formData.get("password"));
  if (!password.success) return { error: firstIssue(password.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: email.data,
    password: password.data,
  });

  if (error) return { error: friendlyAuthError(error.message) };

  revalidatePath("/", "layout");
  redirect(safeNext(formData.get("next")) ?? "/dashboard");
}

export async function logoutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

export async function requestPasswordResetAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) return { error: firstIssue(email.error) };

  const supabase = await createClient();
  const origin = await getOrigin();

  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  // Rate limits are surfaced; account existence is deliberately not.
  if (error && error.status === 429) {
    return { error: friendlyAuthError(error.message) };
  }

  return {
    success: "If that email belongs to a DUOLAND account, a reset link is on its way.",
  };
}

export async function updatePasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const password = passwordSchema.safeParse(formData.get("password"));
  if (!password.success) return { error: firstIssue(password.error) };

  if (formData.get("confirm") !== formData.get("password")) {
    return { error: "The two passwords do not match." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: password.data });

  if (error) return { error: friendlyAuthError(error.message) };

  revalidatePath("/", "layout");
  redirect("/dashboard");
}
