"use client";

import { useEffect, useRef, useState } from "react";
import type { Room } from "@/entities/room";
import { ApiError } from "@/shared";
import { Button, Dialog } from "@/shared/ui";
import { deleteRoom } from "../api/rooms-api";
import { roomErrorMessage } from "../model/room-error";

export function DeleteRoomDialog({
  room,
  onClose,
  onDeleted,
  onForbidden,
  onUnavailable,
  onUnauthorized,
}: {
  room: Room;
  onClose: () => void;
  onDeleted: () => void;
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
      await deleteRoom(room.id);
      if (!mounted.current) return;
      onDeleted();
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
      setFormError(roomErrorMessage(error));
    } finally {
      pendingRef.current = false;
      if (mounted.current) setPending(false);
    }
  }

  return (
    <Dialog
      open
      title="Delete room?"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <p className="break-words font-semibold">{room.title}</p>
      <p className="mt-3 text-sm text-muted">
        This will permanently delete the room and remove its member access and room-specific content. Original uploaded
        videos will not be deleted.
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
        <Button
          type="button"
          variant="destructive"
          disabled={pending}
          aria-busy={pending || undefined}
          onClick={() => void confirm()}
        >
          {pending ? "Deleting…" : "Delete room"}
        </Button>
      </div>
    </Dialog>
  );
}
