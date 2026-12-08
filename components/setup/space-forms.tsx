"use client";

import { useActionState, useState } from "react";

import { createSpaceAction, joinSpaceAction, rotateInviteAction } from "@/app/setup/actions";
import { Button } from "@/components/ui/button";
import { FormMessage, TextInput } from "@/components/ui/field";

export function CreateSpaceForm() {
  const [state, formAction, pending] = useActionState(createSpaceAction, undefined);

  return (
    <form action={formAction} className="space-y-4">
      <p className="text-sm leading-relaxed text-mist">
        You become the first member. DUOLAND generates a single-use invitation code for your person.
      </p>
      {state?.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      {state?.success ? <FormMessage tone="success">{state.success}</FormMessage> : null}
      <Button type="submit" pending={pending} className="w-full">
        {pending ? "Building your world…" : "Create our world"}
      </Button>
    </form>
  );
}

export function JoinSpaceForm({ initialCode = "" }: { initialCode?: string }) {
  const [state, formAction, pending] = useActionState(joinSpaceAction, undefined);
  const [code, setCode] = useState(initialCode);

  return (
    <form action={formAction} className="space-y-4">
      <p className="text-sm leading-relaxed text-mist">
        Your person created a DUOLAND and sent you a code. Paste it here — the door closes behind you.
      </p>

      <TextInput
        name="code"
        value={code}
        onChange={(event) => setCode(event.target.value.toUpperCase())}
        placeholder="XXXXX-XXXXX-XXXXX"
        aria-label="Invitation code"
        className="text-center font-mono text-lg tracking-[0.28em]"
        maxLength={17}
        required
        autoComplete="off"
        spellCheck={false}
      />

      {state?.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}

      <Button type="submit" pending={pending} variant="secondary" className="w-full">
        Join this world
      </Button>
    </form>
  );
}

export function RotateInviteForm() {
  const [state, formAction, pending] = useActionState(rotateInviteAction, undefined);

  return (
    <form action={formAction} className="space-y-2">
      {state?.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      {state?.success ? <FormMessage tone="success">{state.success}</FormMessage> : null}
      <Button type="submit" pending={pending} variant="ghost" size="sm">
        Generate a new code
      </Button>
    </form>
  );
}
