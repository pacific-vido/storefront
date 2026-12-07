"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui";
import { emailCooldownMessage, messageForApiError } from "../model/messages";
import { authPathWithReturn, authReturnLabel } from "../model/return-path";
import { validateEmailAddress } from "../model/validation";
import { TextEntry } from "./text-entry";
import { useAuthReturnPath } from "./use-auth-return-path";

const COOLDOWN_MS = 60_000;
const linkClass = "font-semibold text-link underline decoration-brand/40 underline-offset-2";

export function NeutralEmailForm({
  title,
  description,
  formLabel,
  successMessage,
  submitLabel,
  pendingLabel,
  onRequest,
}: {
  title: string;
  description: string;
  formLabel: string;
  successMessage: string;
  submitLabel: string;
  pendingLabel: string;
  onRequest: (email: string) => Promise<void>;
}) {
  const returnPath = useAuthReturnPath();
  const returnLabel = authReturnLabel(returnPath);
  const baseId = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const pendingRef = useRef(false);
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (cooldownUntil === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  const remaining = cooldownUntil === null ? 0 : Math.max(0, Math.ceil((cooldownUntil - now) / 1000));
  const cooling = remaining > 0;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current || cooling) return;
    const parsed = validateEmailAddress(email);
    if (!parsed.ok) {
      setFieldError(parsed.error);
      setFormError(null);
      setSuccess(false);
      emailRef.current?.focus();
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setFieldError(null);
    setFormError(null);
    setSuccess(false);
    try {
      await onRequest(parsed.email);
      const started = Date.now();
      setNow(started);
      setCooldownUntil(started + COOLDOWN_MS);
      setSuccess(true);
    } catch (error) {
      setSuccess(false);
      setFormError(messageForApiError(error));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <form aria-label={formLabel} noValidate onSubmit={(event) => void onSubmit(event)}>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted">{description}</p>
      <div className="mt-6 space-y-4">
        {success ? (
          <div role="status" className="rounded-xl border border-brand/30 bg-brand-soft px-4 py-4 text-sm">
            <p>{successMessage}</p>
            {cooling ? <p className="mt-2">{emailCooldownMessage(remaining)}</p> : null}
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
          error={fieldError ?? undefined}
          disabled={pending}
          inputRef={emailRef}
          onChange={setEmail}
        />
        <Button type="submit" className="w-full" disabled={pending || cooling} aria-busy={pending || undefined}>
          {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
          {pending ? pendingLabel : submitLabel}
        </Button>
      </div>
      <p className="mt-5 flex flex-col items-center gap-3 text-center text-sm text-muted">
        <Link href={authPathWithReturn("/login", returnPath)} className={linkClass}>
          Sign in
        </Link>
        {returnPath && returnLabel ? (
          <Link href={returnPath} prefetch={false} className={linkClass}>
            {returnLabel}
          </Link>
        ) : null}
      </p>
    </form>
  );
}
