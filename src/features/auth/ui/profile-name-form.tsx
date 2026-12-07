"use client";

import { LoaderCircle, Lock } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import type { AuthAccount } from "@/entities/user";
import { ApiError } from "@/shared";
import { Button, Input, Label, notify } from "@/shared/ui";
import { PROFILE_SAVED, messageForApiError } from "../model/messages";
import { endLocalSession, updateProfile } from "../model/session-store";
import { validateDisplayName } from "../model/validation";
import { TextEntry, fieldClass } from "./text-entry";

const LENGTH_ERROR = "Display name must be 1–60 characters.";

export function ProfileNameForm({ user }: { user: AuthAccount }) {
  const baseId = useId();
  const pendingRef = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(user.displayName);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const trimmed = draft.trim();
  const unchanged = trimmed === user.displayName;
  const lengthError = trimmed.length < 1 || trimmed.length > 60 ? LENGTH_ERROR : null;
  const shownFieldError = fieldError ?? lengthError;
  const emailNoteId = `${baseId}-email-note`;

  function onCancel() {
    setDraft(user.displayName);
    setFieldError(null);
    setFormError(null);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;
    const parsed = validateDisplayName(draft, user.displayName);
    if (!parsed.ok) {
      setFormError(null);
      setFieldError(parsed.error);
      if (parsed.error) nameRef.current?.focus();
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setFieldError(null);
    setFormError(null);
    try {
      const account = await updateProfile(parsed.displayName);
      setDraft(account.displayName);
      notify(PROFILE_SAVED);
    } catch (error) {
      if (error instanceof ApiError && error.kind === "unauthorized") {
        endLocalSession("session-ended");
        return;
      }
      if (error instanceof ApiError && error.kind === "validation") {
        setFieldError(LENGTH_ERROR);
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
    <form aria-label="Edit profile" className="min-w-0" noValidate onSubmit={(event) => void onSubmit(event)}>
      <div className="max-w-xl min-w-0 space-y-4">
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
          error={shownFieldError ?? undefined}
          disabled={pending}
          inputRef={nameRef}
          onChange={(value) => {
            setDraft(value);
            setFieldError(null);
          }}
        />
        <div className="min-w-0">
          <Label htmlFor={`${baseId}-email`}>Email address</Label>
          <div className="relative mt-1">
            <Input
              id={`${baseId}-email`}
              value={user.email}
              readOnly
              aria-readonly="true"
              aria-describedby={emailNoteId}
              autoComplete="email"
              spellCheck={false}
              className={`bg-secondary pr-10 ${fieldClass}`}
            />
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
            />
          </div>
          <p id={emailNoteId} className="mt-1 text-sm text-muted">
            Email address cannot be changed.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            type="submit"
            className="w-full sm:w-auto"
            disabled={pending || unchanged || lengthError !== null}
            aria-busy={pending || undefined}
          >
            {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
            {pending ? "Saving…" : "Save changes"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="w-full sm:w-auto"
            disabled={pending || (draft === user.displayName && !fieldError && !formError)}
            onClick={onCancel}
          >
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
}
