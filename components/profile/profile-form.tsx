"use client";

import { useActionState, useState } from "react";

import { saveProfileAction } from "@/app/profile/actions";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, TextInput } from "@/components/ui/field";

export function ProfileForm({
  username,
  avatarUrl,
  email,
  submitLabel = "Save profile",
}: {
  username: string | null;
  avatarUrl: string | null;
  email?: string | null;
  submitLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(saveProfileAction, undefined);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState(username ?? "");

  return (
    <form action={formAction} className="space-y-6">
      <div className="flex items-center gap-4">
        <Avatar url={preview ?? avatarUrl} name={name || username} size={72} />
        <div className="min-w-0 flex-1">
          <Field label="Profile picture" hint="PNG / JPEG / WebP · 2 MB">
            <input
              type="file"
              name="avatar"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                setPreview(file ? URL.createObjectURL(file) : null);
              }}
              className="w-full cursor-pointer rounded-2xl border border-violet-300/15 bg-black/25 px-3 py-2.5 text-xs text-violet-100/70 file:mr-3 file:rounded-full file:border-0 file:bg-violet-500/25 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-violet-100"
            />
          </Field>
        </div>
      </div>

      <Field label="Username" hint="3–20 characters" htmlFor="username">
        <TextInput
          id="username"
          name="username"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          minLength={3}
          maxLength={20}
          pattern="[a-zA-Z0-9_]+"
          placeholder="your_name"
          autoComplete="username"
        />
      </Field>

      {email ? (
        <Field label="Email" hint="Used for sign in">
          <TextInput value={email} readOnly disabled />
        </Field>
      ) : null}

      {state?.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      {state?.success ? <FormMessage tone="success">{state.success}</FormMessage> : null}

      <Button type="submit" pending={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
