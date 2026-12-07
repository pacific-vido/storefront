import { describe, expect, it } from "vitest";
import { ROOM_ROLE_LABEL, memberMenuActions, roomActionsFor } from "./room-permissions";

describe("room actions", () => {
  it("lets only the owner manage the room and its members", () => {
    expect(roomActionsFor("OWNER")).toEqual({
      canEdit: true,
      canDelete: true,
      canManageMembers: true,
      canLeave: false,
    });
    expect(roomActionsFor("EDITOR")).toEqual({
      canEdit: false,
      canDelete: false,
      canManageMembers: false,
      canLeave: true,
    });
    expect(roomActionsFor("VIEWER")).toEqual({
      canEdit: false,
      canDelete: false,
      canManageMembers: false,
      canLeave: true,
    });
  });

  it("hides member actions for the owner row and for every non-owner", () => {
    expect(memberMenuActions("OWNER", "EDITOR")).toEqual({ canChangeRole: true, canRemove: true });
    expect(memberMenuActions("OWNER", "VIEWER")).toEqual({ canChangeRole: true, canRemove: true });
    expect(memberMenuActions("OWNER", "OWNER")).toEqual({ canChangeRole: false, canRemove: false });
    expect(memberMenuActions("EDITOR", "VIEWER")).toEqual({ canChangeRole: false, canRemove: false });
    expect(memberMenuActions("VIEWER", "EDITOR")).toEqual({ canChangeRole: false, canRemove: false });
  });

  it("labels the three local roles", () => {
    expect(ROOM_ROLE_LABEL).toEqual({ OWNER: "Owner", EDITOR: "Editor", VIEWER: "Viewer" });
  });
});
