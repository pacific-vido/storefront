"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import type { AuthAccount } from "@/entities/user";
import { Button } from "@/shared/ui";
import { describePasswordChangeFailure, type PasswordChangeRecovery } from "../model/messages";
import { changePassword, endLocalSession } from "../model/session-store";
import { validateChangePassword, type ChangePasswordErrors } from "../model/validation";
import { PasswordField } from "./password-field";

const linkClass = "font-semibold text-link underline decoration-brand/40 underline-offset-2";

export function ChangePasswordForm({ user }: { user: AuthAccount }) {
  const baseId = useId();
  const pendingRef = useRef(false);
  const currentRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<ChangePasswordErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<PasswordChangeRecovery | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;
    const parsed = validateChangePassword({ currentPassword, newPassword, confirmPassword }, user.email);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      setFormError(null);
      setRecovery(null);
      if (parsed.errors.currentPassword) currentRef.current?.focus();
      else if (parsed.errors.newPassword) newRef.current?.focus();
      else confirmRef.current?.focus();
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setErrors({});
    setFormError(null);
    setRecovery(null);
    try {
      await changePassword(parsed.currentPassword, parsed.newPassword);
    } catch (error) {
      const failure = describePasswordChangeFailure(error);
      if (failure.kind === "session") {
        endLocalSession("session-ended");
        return;
      }
      if (failure.kind === "field") {
        setErrors({ [failure.field]: failure.message });
        if (failure.field === "currentPassword") currentRef.current?.focus();
        else newRef.current?.focus();
        return;
      }
      setFormError(failure.message);
      setRecovery(failure.recovery);
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <form aria-label="Change password" noValidate onSubmit={(event) => void onSubmit(event)}>
      <h3 className="font-display text-xl font-bold tracking-tight">Change password</h3>
      <p className="mt-2 text-sm text-muted">Use 12–128 characters. The new password must be different from the current one.</p>
      <div className="mt-5 space-y-4">
        {formError ? (
          <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <p>{formError}</p>
            {recovery ? (
              <div className="mt-3 flex flex-col items-start gap-3">
                <Button type="button" variant="secondary" onClick={() => endLocalSession(recovery)}>
                  Sign in again
                </Button>
                <Link href="/forgot-password" prefetch={false} className={linkClass}>
                  Forgot password
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}
        <PasswordField
          id={`${baseId}-current`}
          name="currentPassword"
          label="Current password"
          autoComplete="current-password"
          visibilityLabel="current password"
          value={currentPassword}
          error={errors.currentPassword}
          disabled={pending}
          inputRef={currentRef}
          onChange={setCurrentPassword}
        />
        <PasswordField
          id={`${baseId}-new`}
          name="newPassword"
          label="New password"
          autoComplete="new-password"
          visibilityLabel="new password"
          value={newPassword}
          error={errors.newPassword}
          disabled={pending}
          inputRef={newRef}
          hint="Use 12–128 characters."
          onChange={setNewPassword}
        />
        <PasswordField
          id={`${baseId}-confirm`}
          name="confirmPassword"
          label="Confirm new password"
          autoComplete="new-password"
          visibilityLabel="new password confirmation"
          value={confirmPassword}
          error={errors.confirmPassword}
          disabled={pending}
          inputRef={confirmRef}
          onChange={setConfirmPassword}
        />
        <Button type="submit" className="w-full sm:w-auto" disabled={pending} aria-busy={pending || undefined}>
          {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
          {pending ? "Changing password…" : "Change password"}
        </Button>
      </div>
    </form>
  );
}
