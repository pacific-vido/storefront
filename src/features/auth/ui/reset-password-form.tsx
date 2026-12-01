"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button } from "@/shared/ui";
import {
  RATE_LIMIT_ERROR,
  RESET_INVALID,
  RESET_MALFORMED,
  RESET_MISSING,
  RESET_PASSWORD_REJECTED,
  RESET_SUCCESS,
  RESET_UNCERTAIN,
} from "../model/messages";
import {
  capturePasswordResetToken,
  getOneTimeServerSnapshot,
  getResetSnapshot,
  rememberOneTimeMarker,
  submitPasswordReset,
  subscribeReset,
  type OneTimeView,
} from "../model/one-time-link";
import { validateResetPassword, type ResetErrors } from "../model/validation";
import { PasswordField } from "./password-field";

const linkClass = "font-semibold text-link underline decoration-brand/40 underline-offset-2";

function useResetView(): OneTimeView {
  const view = useSyncExternalStore(subscribeReset, getResetSnapshot, getOneTimeServerSnapshot);
  useEffect(() => {
    capturePasswordResetToken();
  }, []);
  return view;
}

export function ResetPasswordForm() {
  const view = useResetView();
  const baseId = useId();
  const pendingRef = useRef(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<ResetErrors>({});

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current || view.status === "submitting") return;
    const parsed = validateResetPassword({ password, confirmPassword });
    if (!parsed.ok) {
      setErrors(parsed.errors);
      if (parsed.errors.password) passwordRef.current?.focus();
      else confirmRef.current?.focus();
      return;
    }

    pendingRef.current = true;
    setErrors({});
    try {
      const result = await submitPasswordReset(parsed.password);
      if (result.status === "success") rememberOneTimeMarker("password-reset");
      if (result.status === "password-rejected") {
        setErrors({ password: RESET_PASSWORD_REJECTED });
        passwordRef.current?.focus();
      }
      if (result.status === "success" || result.status === "invalid" || result.status === "uncertain") {
        setPassword("");
        setConfirmPassword("");
      }
    } finally {
      pendingRef.current = false;
    }
  }

  if (view.status === "preparing") {
    return (
      <p role="status" className="text-sm text-muted">
        Checking this reset link…
      </p>
    );
  }

  if (view.status === "success") {
    return (
      <div role="status" className="rounded-xl border border-brand/30 bg-brand-soft px-4 py-4">
        <h1 className="font-display text-2xl font-extrabold tracking-tight">Password updated</h1>
        <p className="mt-3 text-sm text-foreground">{RESET_SUCCESS}</p>
        <Button asChild className="mt-4 w-full">
          <Link href="/login" prefetch={false}>
            Sign in
          </Link>
        </Button>
      </div>
    );
  }

  if (view.status === "ready" || view.status === "submitting" || view.status === "rate-limit" || view.status === "password-rejected") {
    const submitting = view.status === "submitting";
    return (
      <form aria-label="Reset password" noValidate onSubmit={(event) => void onSubmit(event)}>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Reset password</h1>
        <p className="mt-2 text-sm text-muted">Choose a new password, then sign in with it.</p>
        <div className="mt-6 space-y-4">
          {view.status === "rate-limit" ? (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {RATE_LIMIT_ERROR}
            </p>
          ) : null}
          <PasswordField
            id={`${baseId}-password`}
            name="newPassword"
            label="New password"
            autoComplete="new-password"
            value={password}
            error={errors.password}
            disabled={submitting}
            inputRef={passwordRef}
            hint="Use 12–128 characters."
            onChange={setPassword}
          />
          <PasswordField
            id={`${baseId}-confirm`}
            name="confirmPassword"
            label="Confirm new password"
            autoComplete="new-password"
            value={confirmPassword}
            error={errors.confirmPassword}
            disabled={submitting}
            inputRef={confirmRef}
            onChange={setConfirmPassword}
          />
          <Button type="submit" className="w-full" disabled={submitting} aria-busy={submitting || undefined}>
            {submitting ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
            {submitting ? "Updating password…" : "Reset password"}
          </Button>
        </div>
        <p className="mt-5 text-center text-sm text-muted">
          <Link href="/login" prefetch={false} className={linkClass}>
            Back to sign in
          </Link>
        </p>
      </form>
    );
  }

  const message =
    view.status === "missing" ? RESET_MISSING : view.status === "malformed" ? RESET_MALFORMED : view.status === "uncertain" ? RESET_UNCERTAIN : RESET_INVALID;

  return (
    <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-4">
      <h1 className="font-display text-2xl font-extrabold tracking-tight">Reset password</h1>
      <p className="mt-3 text-sm">{message}</p>
      <div className="mt-4 flex flex-col items-start gap-3">
        <Link href="/login" prefetch={false} className={linkClass}>
          Back to sign in
        </Link>
        <Link href="/forgot-password" prefetch={false} className={linkClass}>
          Request a new reset link
        </Link>
      </div>
    </div>
  );
}
