import type { CreateRoomRequest, Room, UpdateRoomRequest } from "@/entities/room";

export const ROOM_TITLE_MIN = 1;
export const ROOM_TITLE_MAX = 80;
export const ROOM_DESCRIPTION_MAX = 400;

export function roomTitleError(value: string): string | null {
  const title = value.trim();
  if (title.length < ROOM_TITLE_MIN) return "Enter a room name.";
  if (title.length > ROOM_TITLE_MAX) return "Room name must be 80 characters or fewer.";
  return null;
}

export function roomDescriptionError(value: string): string | null {
  if (value.trim().length > ROOM_DESCRIPTION_MAX) return "Description must be 400 characters or fewer.";
  return null;
}

export function buildCreateRoomRequest(title: string, description: string): CreateRoomRequest | null {
  if (roomTitleError(title) || roomDescriptionError(description)) return null;
  const trimmedDescription = description.trim();
  const request: CreateRoomRequest = { title: title.trim() };
  if (trimmedDescription.length > 0) request.description = trimmedDescription;
  return request;
}

export function buildUpdateRoomRequest(
  current: Pick<Room, "title" | "description">,
  title: string,
  description: string,
): UpdateRoomRequest | null {
  if (roomTitleError(title) || roomDescriptionError(description)) return null;
  const nextTitle = title.trim();
  const nextDescription = description.trim();
  const request: UpdateRoomRequest = {};
  if (nextTitle !== current.title) request.title = nextTitle;
  if (nextDescription !== current.description) request.description = nextDescription;
  if (request.title === undefined && request.description === undefined) return null;
  return request;
}
