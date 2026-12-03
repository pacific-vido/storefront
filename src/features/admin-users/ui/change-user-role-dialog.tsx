"use client";

import { useEffect, useRef, useState } from "react";
import type { AdminUser, GlobalRoleName } from "@/entities/user";
import { Button, Dialog } from "@/shared/ui";
import { updateAdminUserRole } from "../api/admin-users-api";
import { adminErrorMessage } from "../model/admin-error";
import { GLOBAL_ROLE_ORDER, ROLE_CONTENT, canOfferSuperAdmin } from "../model/presentation";

export function ChangeUserRoleDialog({
  user,
  currentUserId,
  onClose,
  onUpdated,
  onFailure,
}: {
  user: AdminUser;
  currentUserId: string;
  onClose: () => void;
  onUpdated: (user: AdminUser) => void;
  onFailure: (error: unknown) => void;
}) {
  const [next, setNext] = useState<GlobalRoleName>(user.globalRole);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingRef = useRef(false);
  const mounted = useRef(true);
  const superAdminAllowed = canOfferSuperAdmin(user);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function save() {
    if (pendingRef.current || next === user.globalRole) return;
    pendingRef.current = true;
    setPending(true);
    setError(null);
    try {
      const updated = await updateAdminUserRole(user.id, next);
      if (!mounted.current) return;
      onUpdated(updated);
    } catch (caught) {
      if (!mounted.current) return;
      setError(adminErrorMessage(caught));
      onFailure(caught);
    } finally {
      pendingRef.current = false;
      if (mounted.current) setPending(false);
    }
  }

  return (
    <Dialog
      open
      title="Change role"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <p className="break-words font-semibold">{user.displayName}</p>
      <p className="mt-1 break-all text-sm text-muted">{user.email}</p>
      <p className="mt-3 text-sm">
        Current role: <span className="font-semibold">{ROLE_CONTENT[user.globalRole].label}</span>
      </p>
      {user.id === currentUserId ? (
        <p className="mt-3 rounded-xl border border-border bg-secondary px-3 py-2 text-sm" role="note">
          You are changing your own role. If you are no longer a super administrator, administration will close.
        </p>
      ) : null}
      <fieldset className="mt-4 space-y-3" disabled={pending}>
        <legend className="text-sm font-medium">New role</legend>
        {GLOBAL_ROLE_ORDER.map((role) => {
          const blocked = role === "SUPER_ADMIN" && !superAdminAllowed;
          return (
            <label key={role} className="flex items-start gap-3 rounded-xl border border-border px-3 py-2">
              <input
                className="mt-1"
                type="radio"
                name="globalRole"
                value={role}
                checked={next === role}
                disabled={blocked}
                onChange={() => setNext(role)}
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{ROLE_CONTENT[role].label}</span>
                <span className="mt-1 block text-sm text-muted">{ROLE_CONTENT[role].description}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      {!superAdminAllowed ? (
        <p className="mt-3 text-sm text-muted">
          Only an enabled user with a verified email can become a super administrator.
        </p>
      ) : null}
      {next === "SUPER_ADMIN" ? (
        <p className="mt-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="note">
          This role grants full access to platform user management.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" disabled={pending || next === user.globalRole} aria-busy={pending || undefined} onClick={() => void save()}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </Dialog>
  );
}
