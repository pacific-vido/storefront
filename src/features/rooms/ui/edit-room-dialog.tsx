"use client";

import { useEffect, useRef, useState } from "react";
import type { Room } from "@/entities/room";
import { ApiError } from "@/shared";
import { Dialog } from "@/shared/ui";
import { updateRoom } from "../api/rooms-api";
import { roomErrorMessage } from "../model/room-error";
import { buildUpdateRoomRequest, roomDescriptionError, roomTitleError } from "../model/room-validation";
import { RoomForm } from "./room-form";

export function EditRoomDialog({
  room,
  onClose,
  onUpdated,
  onForbidden,
  onUnavailable,
  onUnauthorized,
}: {
  room: Room;
  onClose: () => void;
  onUpdated: (room: Room) => void;
  onForbidden: () => void;
  onUnavailable: () => void;
  onUnauthorized: () => void;
}) {
  const [title, setTitle] = useState(room.title);
  const [description, setDescription] = useState(room.description);
  const [attempted, setAttempted] = useState(false);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const pendingRef = useRef(false);
  const mounted = useRef(true);
  const titleError = roomTitleError(title);
  const descriptionError = roomDescriptionError(description);
  const patch = !titleError && !descriptionError ? buildUpdateRoomRequest(room, title, description) : null;
  const unchanged = !titleError && !descriptionError && patch === null;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit() {
    setAttempted(true);
    if (titleError || descriptionError || !patch || pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setFormError(null);
    try {
      const updated = await updateRoom(room.id, patch);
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
      title="Edit room"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <RoomForm
        title={title}
        description={description}
        titleError={attempted ? titleError : null}
        descriptionError={attempted ? descriptionError : null}
        pending={pending}
        formError={formError}
        submitLabel="Save changes"
        pendingLabel="Saving…"
        submitDisabled={unchanged}
        onTitle={setTitle}
        onDescription={setDescription}
        onSubmit={() => void submit()}
        onCancel={onClose}
      />
    </Dialog>
  );
}
