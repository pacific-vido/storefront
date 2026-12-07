"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared";
import { Button, Dialog } from "@/shared/ui";
import { leaveRoom } from "../api/members-api";
import { memberErrorMessage } from "../model/member-error";

export function LeaveRoomDialog({
  roomId,
  roomTitle,
  onClose,
  onLeft,
  onForbidden,
  onUnavailable,
  onUnauthorized,
}: {
  roomId: string;
  roomTitle: string;
  onClose: () => void;
  onLeft: () => void;
  onForbidden: () => void;
  onUnavailable: () => void;
  onUnauthorized: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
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
    setFormError(null);
    try {
      await leaveRoom(roomId);
      if (!mounted.current) return;
      onLeft();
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
      title="Leave room?"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <p className="break-words font-semibold">{roomTitle}</p>
      <p className="mt-3 text-sm text-muted">You will lose access until the owner invites you again.</p>
      {formError ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          variant="destructive"
          disabled={pending}
          aria-busy={pending || undefined}
          onClick={() => void confirm()}
        >
          {pending ? "Leaving…" : "Leave room"}
        </Button>
      </div>
    </Dialog>
  );
}
