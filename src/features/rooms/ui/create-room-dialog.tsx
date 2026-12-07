"use client";

import { useEffect, useRef, useState } from "react";
import type { Room } from "@/entities/room";
import { ApiError } from "@/shared";
import { Dialog } from "@/shared/ui";
import { createRoom } from "../api/rooms-api";
import { roomErrorMessage } from "../model/room-error";
import { buildCreateRoomRequest, roomDescriptionError, roomTitleError } from "../model/room-validation";
import { RoomForm } from "./room-form";

const PRIVATE_NOTE = "This room is private. Only you and invited members can access it.";

export function CreateRoomDialog({
  onClose,
  onCreated,
  onUnauthorized,
}: {
  onClose: () => void;
  onCreated: (room: Room) => void;
  onUnauthorized: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [attempted, setAttempted] = useState(false);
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

  async function submit() {
    setAttempted(true);
    const nextTitleError = roomTitleError(title);
    const nextDescriptionError = roomDescriptionError(description);
    if (nextTitleError || nextDescriptionError) return;
    const body = buildCreateRoomRequest(title, description);
    if (!body || pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setFormError(null);
    try {
      const created = await createRoom(body);
      if (!mounted.current) return;
      onCreated(created);
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof ApiError && error.kind === "unauthorized") {
        onUnauthorized();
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
      title="Create a private room"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <RoomForm
        title={title}
        description={description}
        titleError={attempted ? roomTitleError(title) : null}
        descriptionError={attempted ? roomDescriptionError(description) : null}
        pending={pending}
        formError={formError}
        submitLabel="Create room"
        pendingLabel="Creating…"
        note={PRIVATE_NOTE}
        onTitle={setTitle}
        onDescription={setDescription}
        onSubmit={() => void submit()}
        onCancel={onClose}
      />
    </Dialog>
  );
}
