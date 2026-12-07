"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Button } from "@/shared/ui";
import { authPathWithReturn } from "../model/return-path";
import {
  VERIFY_INVALID,
  VERIFY_MALFORMED,
  VERIFY_MISSING,
  VERIFY_SUCCESS,
  VERIFY_UNCERTAIN,
  RATE_LIMIT_ERROR,
} from "../model/messages";
import { useAuthReturnPath } from "./use-auth-return-path";
import {
  captureEmailVerificationToken,
  getOneTimeServerSnapshot,
  getVerifySnapshot,
  rememberOneTimeMarker,
  submitEmailVerification,
  subscribeVerify,
  type OneTimeView,
} from "../model/one-time-link";

const linkClass = "font-semibold text-link underline decoration-brand/40 underline-offset-2";

function useVerifyView(): OneTimeView {
  const view = useSyncExternalStore(subscribeVerify, getVerifySnapshot, getOneTimeServerSnapshot);
  useEffect(() => {
    captureEmailVerificationToken();
  }, []);
  return view;
}

export function VerifyEmailScreen() {
  const view = useVerifyView();
  const returnPath = useAuthReturnPath();
  const pendingRef = useRef(false);
  const signInHref = authPathWithReturn("/login", returnPath);
  const resendHref = authPathWithReturn("/resend-verification", returnPath);

  async function onVerify() {
    if (pendingRef.current) return;
    if (view.status !== "ready" && view.status !== "rate-limit") return;
    pendingRef.current = true;
    try {
      const result = await submitEmailVerification();
      if (result.status === "success") rememberOneTimeMarker("email-verified");
    } finally {
      pendingRef.current = false;
    }
  }

  if (view.status === "preparing") {
    return (
      <p role="status" className="text-sm text-muted">
        Checking this verification link…
      </p>
    );
  }

  if (view.status === "success") {
    return (
      <div role="status" className="rounded-xl border border-brand/30 bg-brand-soft px-4 py-4">
        <h1 className="font-display text-2xl font-extrabold tracking-tight">Email verified</h1>
        <p className="mt-3 text-sm text-foreground">{VERIFY_SUCCESS}</p>
        <Button asChild className="mt-4 w-full">
          <Link href={signInHref} prefetch={false}>
            Sign in
          </Link>
        </Button>
      </div>
    );
  }

  if (view.status === "ready" || view.status === "submitting" || view.status === "rate-limit") {
    const submitting = view.status === "submitting";
    return (
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Verify email</h1>
        <p className="mt-2 text-sm text-muted">Confirm the link from your email to finish creating your account.</p>
        <div className="mt-6 space-y-4">
          {view.status === "rate-limit" ? (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {RATE_LIMIT_ERROR}
            </p>
          ) : null}
          <Button type="button" className="w-full" disabled={submitting} aria-busy={submitting || undefined} onClick={() => void onVerify()}>
            {submitting ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
            {submitting ? "Verifying…" : "Verify email"}
          </Button>
          <Link href={resendHref} prefetch={false} className={linkClass}>
            Resend verification email
          </Link>
        </div>
      </div>
    );
  }

  const message =
    view.status === "missing"
      ? VERIFY_MISSING
      : view.status === "malformed"
        ? VERIFY_MALFORMED
        : view.status === "uncertain"
          ? VERIFY_UNCERTAIN
          : VERIFY_INVALID;

  return (
    <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-4">
      <h1 className="font-display text-2xl font-extrabold tracking-tight">Verify email</h1>
      <p className="mt-3 text-sm">{message}</p>
      <div className="mt-4 flex flex-col items-start gap-3">
        {view.status === "uncertain" ? (
          <Link href={signInHref} prefetch={false} className={linkClass}>
            Sign in
          </Link>
        ) : null}
        <Link href={resendHref} prefetch={false} className={linkClass}>
          Resend verification email
        </Link>
      </div>
    </div>
  );
}
