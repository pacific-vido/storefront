"use client";

import Link from "next/link";
import { FolderLock, Lock } from "lucide-react";
import { Badge, DropdownMenu, DropdownMenuItem } from "@/shared/ui";
import { formatRoomTimestamp, type Room } from "../model/room";
import { ROOM_ROLE_LABEL, roomActionsFor } from "../model/room-permissions";

export function RoomCard({
  room,
  onOpen,
  onEdit,
  onDelete,
  privacyLabel = "Private",
}: {
  room: Room;
  onOpen?: (room: Room) => void;
  onEdit?: (room: Room) => void;
  onDelete?: (room: Room) => void;
  privacyLabel?: string;
}) {
  const actions = roomActionsFor(room.myRole);
  const showMenu = Boolean(onEdit && onDelete && actions.canEdit);

  return (
    <article
      className={`relative flex h-full min-w-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-sm${onOpen ? " cursor-pointer" : ""}`}
      onClick={(event) => {
        if (!onOpen) return;
        const target = event.target;
        if (!(target instanceof Element) || target.closest("a, button")) return;
        onOpen(room);
      }}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"
        >
          <FolderLock className="size-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-snug">
            <Link
              href={`/rooms/${room.id}`}
              prefetch={false}
              className="line-clamp-2 break-words rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 before:absolute before:inset-0 before:z-0 before:rounded-2xl before:content-['']"
            >
              {room.title}
            </Link>
          </h2>
          {room.description ? (
            <p className="mt-1 line-clamp-3 break-words text-sm text-muted">{room.description}</p>
          ) : null}
        </div>
        {showMenu && onEdit && onDelete ? (
          <div
            className="relative z-10 shrink-0"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <DropdownMenu label={`Actions for ${room.title}`}>
              {onOpen ? <DropdownMenuItem onSelect={() => onOpen(room)}>Open room</DropdownMenuItem> : null}
              <DropdownMenuItem onSelect={() => onEdit(room)}>Edit room</DropdownMenuItem>
              {actions.canDelete ? (
                <DropdownMenuItem destructive onSelect={() => onDelete(room)}>
                  Delete room
                </DropdownMenuItem>
              ) : null}
            </DropdownMenu>
          </div>
        ) : null}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Badge>
          <Lock aria-hidden="true" className="mr-1 size-3" />
          {privacyLabel}
        </Badge>
        <Badge tone={room.myRole === "OWNER" ? "brand" : "neutral"}>{ROOM_ROLE_LABEL[room.myRole]}</Badge>
      </div>
      <p className="mt-3 text-xs text-muted">Updated {formatRoomTimestamp(room.updatedAt)}</p>
    </article>
  );
}
