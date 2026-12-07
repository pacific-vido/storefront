import { describe, expect, it } from "vitest";
import type { Room } from "@/entities/room";
import { buildCreateRoomRequest, buildUpdateRoomRequest, roomDescriptionError, roomTitleError } from "./room-validation";

const room: Pick<Room, "title" | "description"> = {
  title: "Personal training",
  description: "Training videos and materials.",
};

describe("room validation", () => {
  it("requires a trimmed name of 1 to 80 characters", () => {
    expect(roomTitleError("   ")).toBe("Enter a room name.");
    expect(roomTitleError(` ${"a".repeat(81)} `)).toBe("Room name must be 80 characters or fewer.");
    expect(roomTitleError("  Personal training  ")).toBeNull();
  });

  it("allows an empty description and rejects more than 400 characters", () => {
    expect(roomDescriptionError("   ")).toBeNull();
    expect(roomDescriptionError("a".repeat(401))).toBe("Description must be 400 characters or fewer.");
    expect(roomDescriptionError("  Notes  ")).toBeNull();
  });

  it("trims a create body and omits an empty description", () => {
    expect(buildCreateRoomRequest("  Personal training  ", "  Training videos and materials.  ")).toEqual({
      title: "Personal training",
      description: "Training videos and materials.",
    });
    const empty = buildCreateRoomRequest(" Personal training ", "   ");
    expect(empty).toEqual({ title: "Personal training" });
    expect(empty).not.toHaveProperty("ownerId");
    expect(empty).not.toHaveProperty("myRole");
    expect(empty).not.toHaveProperty("globalRole");
    expect(empty).not.toHaveProperty("visibility");
    expect(buildCreateRoomRequest(" ", "Notes")).toBeNull();
  });

  it("sends only changed fields and allows a cleared description", () => {
    expect(buildUpdateRoomRequest(room, "Personal training", "Training videos and materials.")).toBeNull();
    expect(buildUpdateRoomRequest(room, "  Strength  ", "Training videos and materials.")).toEqual({
      title: "Strength",
    });
    expect(buildUpdateRoomRequest(room, "Personal training", "   ")).toEqual({ description: "" });
    expect(buildUpdateRoomRequest(room, " ", "New")).toBeNull();
    const patch = buildUpdateRoomRequest(room, "Strength", "");
    expect(patch).not.toHaveProperty("ownerId");
  });
});
