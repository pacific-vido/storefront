"use client";

import { useEffect, useRef, useState } from "react";
import { ROOM_ROLE_LABEL, type RoomInvitation } from "@/entities/room";
import { ApiError } from "@/shared";
import { Button, Dialog } from "@/shared/ui";
import { revokeRoomInvitation } from "../api/members-api";
import { memberErrorMessage } from "../model/member-error";

export function RevokeInvitationDialog({
  roomId,
  invitation,
  onClose,
  onRevoked,
  onForbidden,
  onUnavailable,
  onUnauthorized,
  onMissing,
}: {
  roomId: string;
  invitation: RoomInvitation;
  onClose: () => void;
  onRevoked: () => void;
  onForbidden: () => void;
  onUnavailable: () => void;
  onUnauthorized: () => void;
  onMissing: () => void;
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
      await revokeRoomInvitation(roomId, invitation.id);
      if (!mounted.current) return;
      onRevoked();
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
        if (error.serverMessage === "Room not found.") onUnavailable();
        else onMissing();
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
      title="Revoke invitation?"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <p className="break-all font-semibold">{invitation.email}</p>
      <p className="mt-3 text-sm">
        Role: <span className="font-semibold">{ROOM_ROLE_LABEL[invitation.grantedRole]}</span>
      </p>
      <p className="mt-3 text-sm text-muted">The link in the email will stop working.</p>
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
          {pending ? "Revoking…" : "Revoke invitation"}
        </Button>
      </div>
    </Dialog>
  );
}
