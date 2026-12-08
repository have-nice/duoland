"use client";

import Link from "next/link";
import { useActionState } from "react";

import { loginAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, TextInput } from "@/components/ui/field";

export function LoginForm({ next, initialError }: { next?: string; initialError?: string }) {
  const [state, formAction, pending] = useActionState(loginAction, initialError ? { error: initialError } : undefined);

  return (
    <form action={formAction} className="glass halo space-y-5 rounded-3xl p-7 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold text-white">Welcome back</h1>
        <p className="mt-1.5 text-sm text-mist">The door is still where you left it.</p>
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

      <Field label="Password" htmlFor="password">
        <TextInput
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="••••••••"
        />
      </Field>

      {state?.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      {state?.success ? <FormMessage tone="success">{state.success}</FormMessage> : null}

      <Button type="submit" pending={pending} className="w-full" size="lg">
        Enter DUOLAND
      </Button>

      <div className="flex items-center justify-between text-sm">
        <Link href="/forgot-password" className="text-violet-300/80 hover:text-violet-200">
          Forgot password?
        </Link>
        <Link href="/register" className="text-violet-300/80 hover:text-violet-200">
          Create a world
        </Link>
      </div>
    </form>
  );
}
