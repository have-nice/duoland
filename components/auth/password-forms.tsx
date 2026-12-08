"use client";

import Link from "next/link";
import { useActionState } from "react";

import { requestPasswordResetAction, updatePasswordAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, TextInput } from "@/components/ui/field";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(requestPasswordResetAction, undefined);

  return (
    <form action={formAction} className="glass halo space-y-5 rounded-3xl p-7 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold text-white">Reset password</h1>
        <p className="mt-1.5 text-sm text-mist">
          We will send a private link to the email on your account.
        </p>
      </div>

      <Field label="Email" htmlFor="email">
        <TextInput id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
      </Field>

      {state?.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      {state?.success ? <FormMessage tone="success">{state.success}</FormMessage> : null}

      <Button type="submit" pending={pending} className="w-full" size="lg">
        Send reset link
      </Button>

      <p className="text-center text-sm text-mist">
        <Link href="/login" className="text-violet-300/90 hover:text-violet-200">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState(updatePasswordAction, undefined);

  return (
    <form action={formAction} className="glass halo space-y-5 rounded-3xl p-7 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold text-white">Choose a new password</h1>
        <p className="mt-1.5 text-sm text-mist">You will stay signed in on this device.</p>
      </div>

      <Field label="New password" hint="8+ characters" htmlFor="password">
        <TextInput
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          placeholder="••••••••"
        />
      </Field>

      <Field label="Confirm password" htmlFor="confirm">
        <TextInput
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          placeholder="••••••••"
        />
      </Field>

      {state?.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}

      <Button type="submit" pending={pending} className="w-full" size="lg">
        Update password
      </Button>
    </form>
  );
}
