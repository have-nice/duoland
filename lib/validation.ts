import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email is required")
  .max(254, "Email is too long")
  .email("Enter a valid email address");

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use at most 72 characters");

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Use at least 3 characters")
  .max(20, "Use at most 20 characters")
  .regex(/^[a-zA-Z0-9_]+$/, "Letters, numbers and underscores only");

export const inviteCodeSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase().replace(/\s+/g, ""))
  .refine((value) => /^[A-HJ-NP-Z2-9]{5}-?[A-HJ-NP-Z2-9]{5}-?[A-HJ-NP-Z2-9]{5}$/.test(value), {
    message: "That does not look like a DUOLAND invite code",
  })
  .transform((value) =>
    value.includes("-") ? value : `${value.slice(0, 5)}-${value.slice(5, 10)}-${value.slice(10, 15)}`,
  );

export const messageSchema = z
  .string()
  .min(1, "Message cannot be empty")
  .max(4000, "Messages are limited to 4000 characters")
  .refine((value) => value.trim().length > 0, { message: "Message cannot be empty" })
  .transform((value) => value.trim());

export type FormState = { error?: string; success?: string } | undefined;

/** Only allow internal, single-slash paths as post-auth destinations. */
export function safeNext(value: FormDataEntryValue | string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  return value;
}

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Please check the values you entered";
}
