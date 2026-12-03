"use client";

import { useEffect, useRef, useState } from "react";
import type { AdminUser } from "@/entities/user";
import { Button, Dialog } from "@/shared/ui";
import { updateAdminUserStatus } from "../api/admin-users-api";
import { adminErrorMessage } from "../model/admin-error";

export function ChangeUserStatusDialog({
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
  const disabling = user.disabledAt === null;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingRef = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function confirm() {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setError(null);
    try {
      const updated = await updateAdminUserStatus(user.id, disabling);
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
      title={disabling ? "Disable user account?" : "Enable user account?"}
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <p className="text-sm text-muted">
        {disabling
          ? "This user will lose access to the platform and all existing sessions will be revoked."
          : "This user will be able to sign in again. Previously revoked sessions will not be restored."}
      </p>
      <p className="mt-4 break-words font-semibold">{user.displayName}</p>
      <p className="mt-1 break-all text-sm text-muted">{user.email}</p>
      {user.id === currentUserId ? (
        <p className="mt-3 rounded-xl border border-border bg-secondary px-3 py-2 text-sm" role="note">
          {disabling
            ? "You are disabling your own account. This browser will return to sign in."
            : "You are changing your own account."}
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
        <Button
          type="button"
          variant={disabling ? "destructive" : "default"}
          disabled={pending}
          aria-busy={pending || undefined}
          onClick={() => void confirm()}
        >
          {pending ? (disabling ? "Disabling…" : "Enabling…") : disabling ? "Disable account" : "Enable account"}
        </Button>
      </div>
    </Dialog>
  );
}
