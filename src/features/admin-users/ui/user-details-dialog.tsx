"use client";

import { useEffect, useState } from "react";
import type { AdminUser } from "@/entities/user";
import { Button, Dialog, Skeleton } from "@/shared/ui";
import { getAdminUser } from "../api/admin-users-api";
import { adminErrorMessage } from "../model/admin-error";
import { ROLE_CONTENT, accountStatusLabel, emailStatusLabel, formatAdminTimestamp } from "../model/presentation";

export function UserDetailsDialog({
  userId,
  onClose,
  onFailure,
}: {
  userId: string;
  onClose: () => void;
  onFailure: (error: unknown) => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void getAdminUser(userId, controller.signal)
      .then((next) => {
        if (!active) return;
        setUser(next);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (!active || controller.signal.aborted) return;
        setError(adminErrorMessage(caught));
        onFailure(caught);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [userId, attempt, onFailure]);

  async function copyId() {
    if (!user) return;
    try {
      await navigator.clipboard.writeText(user.id);
      setCopied(true);
    } catch {
      setCopied(false);
      setError("Could not copy the user ID.");
    }
  }

  return (
    <Dialog open title="User details" onClose={onClose}>
      {error ? (
        <div>
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
          <Button
            type="button"
            className="mt-4"
            variant="secondary"
            onClick={() => {
              setUser(null);
              setError(null);
              setAttempt((value) => value + 1);
            }}
          >
            Retry
          </Button>
        </div>
      ) : null}
      {!user && !error ? (
        <div role="status" aria-label="Loading user">
          <p className="text-sm text-muted">Loading user…</p>
          <Skeleton className="mt-4 h-24 w-full" />
        </div>
      ) : null}
      {user ? (
        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label="Display name" value={user.displayName} />
          <Detail label="Email" value={user.email} />
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-sm font-medium">User ID</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-2">
              <span className="break-all font-mono text-sm">{user.id}</span>
              <Button type="button" variant="secondary" onClick={() => void copyId()}>
                {copied ? "Copied" : "Copy user ID"}
              </Button>
            </dd>
          </div>
          <Detail label="Global role" value={ROLE_CONTENT[user.globalRole].label} />
          <Detail label="Account status" value={accountStatusLabel(user)} />
          <Detail label="Email verification" value={emailStatusLabel(user.emailVerified)} />
          <Detail label="Created at" value={formatAdminTimestamp(user.createdAt)} />
          <Detail label="Updated at" value={formatAdminTimestamp(user.updatedAt)} />
          {user.disabledAt ? <Detail label="Disabled at" value={formatAdminTimestamp(user.disabledAt)} /> : null}
        </dl>
      ) : null}
    </Dialog>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="mt-1 break-all text-sm">{value}</dd>
    </div>
  );
}
