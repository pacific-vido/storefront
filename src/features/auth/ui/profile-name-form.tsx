"use client";

import { LoaderCircle } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import type { AuthAccount } from "@/entities/user";
import { ApiError } from "@/shared";
import { Button } from "@/shared/ui";
import { PROFILE_SAVED, messageForApiError } from "../model/messages";
import { endLocalSession, updateProfile } from "../model/session-store";
import { validateDisplayName } from "../model/validation";
import { TextEntry } from "./text-entry";

export function ProfileNameForm({ user }: { user: AuthAccount }) {
  const baseId = useId();
  const pendingRef = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(user.displayName);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const unchanged = draft.trim() === user.displayName;

  function onCancel() {
    setDraft(user.displayName);
    setFieldError(null);
    setFormError(null);
    setSaved(false);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;
    const parsed = validateDisplayName(draft, user.displayName);
    if (!parsed.ok) {
      setSaved(false);
      setFormError(null);
      setFieldError(parsed.error);
      if (parsed.error) nameRef.current?.focus();
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setFieldError(null);
    setFormError(null);
    setSaved(false);
    try {
      const account = await updateProfile(parsed.displayName);
      setDraft(account.displayName);
      setSaved(true);
    } catch (error) {
      if (error instanceof ApiError && error.kind === "unauthorized") {
        endLocalSession("session-ended");
        return;
      }
      if (error instanceof ApiError && error.kind === "validation") {
        setFieldError("Display name must be 1–60 characters.");
        nameRef.current?.focus();
        return;
      }
      setFormError(messageForApiError(error));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <form aria-label="Edit profile" noValidate onSubmit={(event) => void onSubmit(event)}>
      <div className="space-y-4">
        {saved ? (
          <p role="status" className="rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-sm">
            {PROFILE_SAVED}
          </p>
        ) : null}
        {formError ? (
          <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {formError}
          </p>
        ) : null}
        <TextEntry
          id={`${baseId}-name`}
          name="displayName"
          label="Display name"
          autoComplete="nickname"
          value={draft}
          error={fieldError ?? undefined}
          disabled={pending}
          inputRef={nameRef}
          onChange={(value) => {
            setDraft(value);
            setSaved(false);
          }}
        />
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button type="submit" className="w-full sm:w-auto" disabled={pending || unchanged} aria-busy={pending || undefined}>
            {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
            {pending ? "Saving…" : "Save changes"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="w-full sm:w-auto"
            disabled={pending || (draft === user.displayName && !saved && !fieldError && !formError)}
            onClick={onCancel}
          >
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
}
