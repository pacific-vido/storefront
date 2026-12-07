"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/shared";
import { Button } from "@/shared/ui";
import { authPathWithReturn } from "../model/return-path";
import { signIn } from "../model/session-store";
import { LOGIN_INVALID, LOGIN_UNVERIFIED, loginNoticeCopy, messageForApiError } from "../model/messages";
import { validateLogin, type LoginErrors } from "../model/validation";
import { useAuth } from "./auth-provider";
import { PasswordField } from "./password-field";
import { TextEntry } from "./text-entry";
import { useAuthReturnPath } from "./use-auth-return-path";

const linkClass = "font-semibold text-link underline decoration-brand/40 underline-offset-2";

export function LoginForm() {
  const auth = useAuth();
  const router = useRouter();
  const returnPath = useAuthReturnPath();
  const baseId = useId();
  const pendingRef = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<LoginErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (auth.status !== "authenticated" || returnPath === undefined) return;
    router.replace(returnPath ?? "/dashboard");
  }, [auth.status, returnPath, router]);

  if (auth.status === "initializing") {
    return (
      <p role="status" className="text-sm text-muted">
        Loading your session…
      </p>
    );
  }

  if (auth.status === "authenticated") {
    return (
      <p role="status" className="text-sm text-muted">
        {returnPath ? "Redirecting…" : "Redirecting to your dashboard…"}
      </p>
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;
    const result = validateLogin({ email, password });
    if (!result.ok) {
      setErrors(result.errors);
      setFormError(null);
      setUnverified(false);
      if (result.errors.email) emailRef.current?.focus();
      else passwordRef.current?.focus();
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setErrors({});
    setFormError(null);
    setUnverified(false);
    try {
      await signIn(result.value.email, result.value.password);
    } catch (error) {
      if (error instanceof ApiError && error.kind === "forbidden") {
        setUnverified(true);
        return;
      }
      if (error instanceof ApiError && error.kind === "unauthorized") {
        setFormError(LOGIN_INVALID);
        return;
      }
      setFormError(messageForApiError(error));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  const notice = loginNoticeCopy(auth.loginNotice);

  return (
    <form aria-label="Sign in" noValidate onSubmit={onSubmit}>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Sign in</h1>
      <p className="mt-2 text-sm text-muted">Use the email and password for your Pacificvido account.</p>
      <div className="mt-6 space-y-4">
        {notice ? (
          <p
            role={notice.tone === "success" ? "status" : "alert"}
            className={
              notice.tone === "success"
                ? "rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-sm"
                : "rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            }
          >
            {notice.text}
          </p>
        ) : null}
        {unverified ? (
          <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm">
            <p>{LOGIN_UNVERIFIED}</p>
            <Link href={authPathWithReturn("/resend-verification", returnPath)} prefetch={false} className={`mt-2 inline-flex ${linkClass}`}>
              Resend verification email
            </Link>
          </div>
        ) : null}
        {formError ? (
          <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {formError}
          </p>
        ) : null}
        <TextEntry
          id={`${baseId}-email`}
          name="email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          error={errors.email}
          disabled={pending}
          inputRef={emailRef}
          onChange={setEmail}
        />
        <PasswordField
          id={`${baseId}-password`}
          name="password"
          label="Password"
          autoComplete="current-password"
          value={password}
          error={errors.password}
          disabled={pending}
          inputRef={passwordRef}
          onChange={setPassword}
        />
        <div className="flex justify-end">
          <Link href="/forgot-password" prefetch={false} className={`text-sm ${linkClass}`}>
            Forgot password
          </Link>
        </div>
        <Button type="submit" className="w-full" disabled={pending} aria-busy={pending || undefined}>
          {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </div>
      <p className="mt-5 text-center text-sm text-muted">
        New to Pacificvido?{" "}
        <Link href={authPathWithReturn("/register", returnPath)} className={linkClass}>
          Create account
        </Link>
      </p>
    </form>
  );
}
