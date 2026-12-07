"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/ui";
import { registerAccount } from "../api/auth-api";
import { messageForApiError, REGISTRATION_SUCCESS } from "../model/messages";
import { authPathWithReturn } from "../model/return-path";
import { validateRegister, type RegisterErrors } from "../model/validation";
import { useAuth } from "./auth-provider";
import { PasswordField } from "./password-field";
import { TextEntry } from "./text-entry";
import { useAuthReturnPath } from "./use-auth-return-path";

const linkClass = "font-semibold text-link underline decoration-brand/40 underline-offset-2";

export function RegisterForm() {
  const auth = useAuth();
  const router = useRouter();
  const returnPath = useAuthReturnPath();
  const baseId = useId();
  const pendingRef = useRef(false);
  const displayNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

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

  if (succeeded) {
    return (
      <div role="status" className="rounded-xl border border-brand/30 bg-brand-soft px-4 py-4">
        <h1 className="font-display text-2xl font-extrabold tracking-tight">Check your email</h1>
        <p className="mt-3 text-sm text-foreground">{REGISTRATION_SUCCESS}</p>
        <div className="mt-4 flex flex-col items-start gap-3">
          <Link href={authPathWithReturn("/login", returnPath)} className={linkClass}>
            Sign in
          </Link>
          <Link href={authPathWithReturn("/resend-verification", returnPath)} prefetch={false} className={linkClass}>
            Resend verification email
          </Link>
        </div>
      </div>
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;
    const result = validateRegister({ displayName, email, password, confirmPassword });
    if (!result.ok) {
      setErrors(result.errors);
      setFormError(null);
      focusField(result.errors, {
        displayName: displayNameRef.current,
        email: emailRef.current,
        password: passwordRef.current,
        confirmPassword: confirmRef.current,
      });
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setErrors({});
    setFormError(null);
    try {
      await registerAccount(result.value);
      setPassword("");
      setConfirmPassword("");
      setSucceeded(true);
    } catch (error) {
      setFormError(messageForApiError(error));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <form aria-label="Create account" noValidate onSubmit={(event) => void onSubmit(event)}>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Create account</h1>
      <p className="mt-2 text-sm text-muted">
        Choose a display name and a password of at least 12 characters.
      </p>
      <div className="mt-6 space-y-4">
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
          value={displayName}
          error={errors.displayName}
          disabled={pending}
          inputRef={displayNameRef}
          onChange={setDisplayName}
        />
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
          autoComplete="new-password"
          value={password}
          error={errors.password}
          disabled={pending}
          inputRef={passwordRef}
          onChange={setPassword}
        />
        <PasswordField
          id={`${baseId}-confirm`}
          name="confirmPassword"
          label="Confirm password"
          autoComplete="new-password"
          value={confirmPassword}
          error={errors.confirmPassword}
          disabled={pending}
          inputRef={confirmRef}
          onChange={setConfirmPassword}
        />
        <Button type="submit" className="w-full" disabled={pending} aria-busy={pending || undefined}>
          {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
          {pending ? "Creating account…" : "Create account"}
        </Button>
      </div>
      <p className="mt-5 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href={authPathWithReturn("/login", returnPath)} className={linkClass}>
          Sign in
        </Link>
      </p>
    </form>
  );
}

function focusField(
  errors: RegisterErrors,
  fields: Record<keyof RegisterErrors, HTMLInputElement | null>,
) {
  const order: Array<keyof RegisterErrors> = ["displayName", "email", "password", "confirmPassword"];
  const first = order.find((field) => errors[field]);
  if (first) fields[first]?.focus();
}
