"use client";

import { useEffect, useRef, useState } from "react";
import type { RoomMember } from "@/entities/room";
import { ApiError } from "@/shared";
import { Button, Dialog } from "@/shared/ui";
import { removeRoomMember } from "../api/members-api";
import { memberErrorMessage } from "../model/member-error";

export function RemoveMemberDialog({
  roomId,
  member,
  onClose,
  onRemoved,
  onForbidden,
  onUnavailable,
  onUnauthorized,
  onMissing,
}: {
  roomId: string;
  member: RoomMember;
  onClose: () => void;
  onRemoved: () => void;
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
      await removeRoomMember(roomId, member.userId);
      if (!mounted.current) return;
      onRemoved();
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
      title="Remove member?"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <p className="break-words font-semibold">{member.displayName}</p>
      <p className="mt-3 text-sm text-muted">They will lose access to this room. You can invite them again later.</p>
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
          {pending ? "Removing…" : "Remove member"}
        </Button>
      </div>
    </Dialog>
  );
}
