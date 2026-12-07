import { describe, expect, it } from "vitest";
import { ROOM_ROLE_LABEL, roomActionsFor } from "./room-permissions";

describe("room actions", () => {
  it("lets only the owner edit or delete", () => {
    expect(roomActionsFor("OWNER")).toEqual({ canEdit: true, canDelete: true });
    expect(roomActionsFor("EDITOR")).toEqual({ canEdit: false, canDelete: false });
    expect(roomActionsFor("VIEWER")).toEqual({ canEdit: false, canDelete: false });
  });

  it("labels the three local roles", () => {
    expect(ROOM_ROLE_LABEL).toEqual({ OWNER: "Owner", EDITOR: "Editor", VIEWER: "Viewer" });
  });
});
