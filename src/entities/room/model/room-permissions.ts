import type { RoomRole } from "./room";

export const ROOM_ROLE_LABEL: Record<RoomRole, string> = {
  OWNER: "Owner",
  EDITOR: "Editor",
  VIEWER: "Viewer",
};

export interface RoomActions {
  canEdit: boolean;
  canDelete: boolean;
  canManageMembers: boolean;
  canLeave: boolean;
}

export interface MemberMenuActions {
  canChangeRole: boolean;
  canRemove: boolean;
}

/**
 * Local room actions. Global role is intentionally not an argument:
 * a super administrator who is only a viewer cannot manage the room,
 * its members, or its invitations.
 * The server remains the source of truth on the next request.
 */
export function roomActionsFor(role: RoomRole): RoomActions {
  const owner = role === "OWNER";
  return {
    canEdit: owner,
    canDelete: owner,
    canManageMembers: owner,
    canLeave: role === "EDITOR" || role === "VIEWER",
  };
}

/** Owner cannot be edited or removed. Other roles never see member management. */
export function memberMenuActions(actor: RoomRole, target: RoomRole): MemberMenuActions {
  const manager = actor === "OWNER" && target !== "OWNER";
  return { canChangeRole: manager, canRemove: manager };
}
