"use client";

import Link from "next/link";
import { useActionState } from "react";

import { registerAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, TextInput } from "@/components/ui/field";

export function RegisterForm({ next }: { next?: string }) {
  const [state, formAction, pending] = useActionState(registerAction, undefined);
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";

  return (
    <form action={formAction} className="glass halo space-y-5 rounded-3xl p-7 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold text-white">Create your world</h1>
        <p className="mt-1.5 text-sm text-mist">
          {next
            ? "One more step after this: you will join the world that invited you."
            : "Two seats. One invitation. No spectators."}
        </p>
      </div>

      {next ? <input type="hidden" name="next" value={next} /> : null}

      <Field label="Email" htmlFor="email">
        <TextInput
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
        />
      </Field>

      <Field label="Password" hint="8+ characters" htmlFor="password">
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
      {state?.success ? <FormMessage tone="success">{state.success}</FormMessage> : null}

      <Button type="submit" pending={pending} className="w-full" size="lg">
        Create my DUOLAND
      </Button>

      <p className="text-center text-sm text-mist">
        Already have a world?{" "}
        <Link href={loginHref} className="text-violet-300/90 hover:text-violet-200">
          Sign in
        </Link>
      </p>
    </form>
  );
}
