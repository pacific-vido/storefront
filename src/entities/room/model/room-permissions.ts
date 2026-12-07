import type { RoomRole } from "./room";

export const ROOM_ROLE_LABEL: Record<RoomRole, string> = {
  OWNER: "Owner",
  EDITOR: "Editor",
  VIEWER: "Viewer",
};

export interface RoomActions {
  canEdit: boolean;
  canDelete: boolean;
}

/**
 * Local room actions. Global role is intentionally not an argument:
 * a super administrator who is only a viewer cannot manage the room.
 * The server remains the source of truth on the next request.
 */
export function roomActionsFor(role: RoomRole): RoomActions {
  const owner = role === "OWNER";
  return { canEdit: owner, canDelete: owner };
}
