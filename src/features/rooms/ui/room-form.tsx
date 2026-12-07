"use client";

import { useId } from "react";
import { Button, Input, Label, Textarea } from "@/shared/ui";
import { ROOM_DESCRIPTION_MAX } from "../model/room-validation";

export function RoomForm({
  title,
  description,
  titleError,
  descriptionError,
  pending,
  formError,
  submitLabel,
  pendingLabel,
  submitDisabled = false,
  note,
  onTitle,
  onDescription,
  onSubmit,
  onCancel,
}: {
  title: string;
  description: string;
  titleError: string | null;
  descriptionError: string | null;
  pending: boolean;
  formError: string | null;
  submitLabel: string;
  pendingLabel: string;
  submitDisabled?: boolean;
  note?: string;
  onTitle: (value: string) => void;
  onDescription: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const titleErrorId = `${titleId}-error`;
  const descriptionErrorId = `${descriptionId}-error`;
  const descriptionCountId = `${descriptionId}-count`;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <fieldset disabled={pending} className="space-y-4">
        <div>
          <Label htmlFor={titleId}>Room name</Label>
          <Input
            id={titleId}
            value={title}
            autoComplete="off"
            placeholder="e.g. Personal training."
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? titleErrorId : undefined}
            className="mt-1"
            onChange={(event) => onTitle(event.target.value)}
          />
          {titleError ? (
            <p id={titleErrorId} role="alert" className="mt-1 text-sm text-destructive">
              {titleError}
            </p>
          ) : null}
        </div>
        <div>
          <Label htmlFor={descriptionId}>Description</Label>
          <Textarea
            id={descriptionId}
            value={description}
            rows={4}
            aria-invalid={descriptionError ? true : undefined}
            aria-describedby={[descriptionCountId, descriptionError ? descriptionErrorId : null].filter(Boolean).join(" ")}
            className="mt-1"
            onChange={(event) => onDescription(event.target.value)}
          />
          <p id={descriptionCountId} className="mt-1 text-xs text-muted">
            {description.trim().length}/{ROOM_DESCRIPTION_MAX}
          </p>
          {descriptionError ? (
            <p id={descriptionErrorId} role="alert" className="mt-1 text-sm text-destructive">
              {descriptionError}
            </p>
          ) : null}
        </div>
      </fieldset>
      {note ? <p className="mt-4 text-sm text-muted">{note}</p> : null}
      {formError ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || submitDisabled} aria-busy={pending || undefined}>
          {pending ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
