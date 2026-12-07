"use client";

import { useEffect, useRef, useState } from "react";
import { ROOM_ROLE_LABEL, type InvitableRoomRole, type RoomMember } from "@/entities/room";
import { ApiError } from "@/shared";
import { Button, Dialog } from "@/shared/ui";
import { updateRoomMemberRole } from "../api/members-api";
import { memberErrorMessage } from "../model/member-error";

export function ChangeMemberRoleDialog({
  roomId,
  member,
  nextRole,
  onClose,
  onUpdated,
  onForbidden,
  onUnavailable,
  onUnauthorized,
  onMissing,
}: {
  roomId: string;
  member: RoomMember;
  nextRole: InvitableRoomRole;
  onClose: () => void;
  onUpdated: (member: RoomMember) => void;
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
    if (pendingRef.current || nextRole === member.role) return;
    pendingRef.current = true;
    setPending(true);
    setFormError(null);
    try {
      const updated = await updateRoomMemberRole(roomId, member.userId, nextRole);
      if (!mounted.current) return;
      onUpdated(updated);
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
      title="Change role?"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <p className="break-words font-semibold">{member.displayName}</p>
      <p className="mt-3 text-sm">
        Current role: <span className="font-semibold">{ROOM_ROLE_LABEL[member.role]}</span>
      </p>
      <p className="mt-1 text-sm">
        New role: <span className="font-semibold">{ROOM_ROLE_LABEL[nextRole]}</span>
      </p>
      {formError ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" disabled={pending} aria-busy={pending || undefined} onClick={() => void confirm()}>
          {pending ? "Saving…" : "Change role"}
        </Button>
      </div>
    </Dialog>
  );
}
