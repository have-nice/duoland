"use client";

import { useState } from "react";

import { RotateInviteForm } from "@/components/setup/space-forms";
import { Button } from "@/components/ui/button";

export function InvitePanel({ code, origin }: { code: string; origin: string }) {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const link = `${origin}/join/${code}`;

  const copy = async (value: string, kind: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-violet-300/15 bg-black/35 p-4">
        <p className="font-mono text-[10px] tracking-[0.3em] text-violet-200/45 uppercase">
          Invitation code
        </p>
        <p className="mt-2 font-mono text-xl tracking-[0.28em] text-violet-100 select-all sm:text-2xl">
          {code}
        </p>
        <p className="mt-2 text-[11px] text-violet-200/40">
          Single use · expires 14 days after creation
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="secondary" size="sm" onClick={() => copy(code, "code")} className="flex-1">
          {copied === "code" ? "Copied" : "Copy code"}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => copy(link, "link")} className="flex-1">
          {copied === "link" ? "Link copied" : "Copy invite link"}
        </Button>
      </div>

      <div className="divider" />
      <RotateInviteForm />
    </div>
  );
}
