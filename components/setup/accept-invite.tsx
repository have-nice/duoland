"use client";

import { useActionState } from "react";

import { joinSpaceAction } from "@/app/setup/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";

export function AcceptInvite({ code }: { code: string }) {
  const [state, formAction, pending] = useActionState(joinSpaceAction, undefined);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="code" value={code} />
      {state?.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      <Button type="submit" pending={pending} className="w-full" size="lg">
        Join this world
      </Button>
      <p className="text-center text-[11px] text-violet-200/40">
        This uses the invitation and locks the world at two members.
      </p>
    </form>
  );
}
