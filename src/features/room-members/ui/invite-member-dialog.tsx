"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { InvitableRoomRole, RoomInvitation } from "@/entities/room";
import { ApiError } from "@/shared";
import { Button, Dialog, Input, Label } from "@/shared/ui";
import { createRoomInvitation } from "../api/members-api";
import { memberErrorMessage } from "../model/member-error";
import { validateInvitationDraft } from "../model/invitation-validation";

export function InviteMemberDialog({
  roomId,
  onClose,
  onCreated,
  onForbidden,
  onUnavailable,
  onUnauthorized,
}: {
  roomId: string;
  onClose: () => void;
  onCreated: (invitation: RoomInvitation) => void;
  onForbidden: () => void;
  onUnavailable: () => void;
  onUnauthorized: () => void;
}) {
  const emailId = useId();
  const roleName = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"" | InvitableRoomRole>("");
  const [attempted, setAttempted] = useState(false);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const pendingRef = useRef(false);
  const mounted = useRef(true);
  const errors = attempted ? errorsOf(email, role) : { email: null, role: null };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;
    setAttempted(true);
    const parsed = validateInvitationDraft({ email, role });
    if (!parsed.ok) {
      if (parsed.errors.email) emailRef.current?.focus();
      return;
    }
    pendingRef.current = true;
    setPending(true);
    setFormError(null);
    try {
      const created = await createRoomInvitation(roomId, parsed.value);
      if (!mounted.current) return;
      onCreated(created);
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof ApiError && error.kind === "unauthorized") {
        onUnauthorized();
        return;
      }
      if (error instanceof ApiError && error.kind === "forbidden") {
        onForbidden();
        return;
      }
      if (error instanceof ApiError && error.kind === "not-found") {
        onUnavailable();
        return;
      }
      setFormError(memberErrorMessage(error));
    } finally {
      pendingRef.current = false;
      if (mounted.current) setPending(false);
    }
  }

  return (
    <Dialog
      open
      title="Invite member"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <form noValidate onSubmit={(event) => void submit(event)}>
        <p className="text-sm text-muted">They will receive an email invitation for this private room.</p>
        <div className="mt-4">
          <Label htmlFor={emailId}>Email</Label>
          <Input
            ref={emailRef}
            id={emailId}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            disabled={pending}
            aria-invalid={errors.email ? true : undefined}
            className="mt-1"
            onChange={(event) => setEmail(event.target.value)}
          />
          {errors.email ? (
            <p role="alert" className="mt-1 text-sm text-destructive">
              {errors.email}
            </p>
          ) : null}
        </div>
        <fieldset className="mt-4 space-y-2" disabled={pending}>
          <legend className="text-sm font-medium">Role</legend>
          <RoleChoice name={roleName} value="EDITOR" current={role} label="Editor" onChange={setRole} />
          <RoleChoice name={roleName} value="VIEWER" current={role} label="Viewer" onChange={setRole} />
          {errors.role ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.role}
            </p>
          ) : null}
        </fieldset>
        {formError ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {formError}
          </p>
        ) : null}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
            {pending ? "Sending…" : "Send invitation"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function RoleChoice({
  name,
  value,
  current,
  label,
  onChange,
}: {
  name: string;
  value: InvitableRoomRole;
  current: string;
  label: string;
  onChange: (value: InvitableRoomRole) => void;
}) {
  return (
    <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 py-2">
      <input type="radio" name={name} value={value} checked={current === value} onChange={() => onChange(value)} />
      <span className="text-sm font-medium">{label}</span>
    </label>
  );
}

function errorsOf(email: string, role: string): { email: string | null; role: string | null } {
  const parsed = validateInvitationDraft({ email, role });
  return parsed.ok ? { email: null, role: null } : parsed.errors;
}
