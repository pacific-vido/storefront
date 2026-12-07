import { describe, expect, it } from "vitest";
import { formatRoomTimestamp, parseRoom, parseRoomList, type Room } from "./room";

const roomId = "6d5f6c1a-1c2b-4d3e-8f90-123456789abc";
const ownerId = "11111111-1111-4111-8111-111111111111";

function payload(overrides: Record<string, unknown> = {}) {
  return {
    id: roomId,
    title: "Personal training",
    description: "Training videos and materials.",
    ownerId,
    myRole: "OWNER",
    createdAt: "2026-12-04T12:00:00.000Z",
    updatedAt: "2026-12-04T12:30:00.000Z",
    passwordHash: "secret-hash",
    globalRole: "SUPER_ADMIN",
    ...overrides,
  };
}

describe("room parser", () => {
  it("keeps the server role and drops fields the screen does not render", () => {
    const room = parseRoom(payload({ myRole: "VIEWER", globalRole: "SUPER_ADMIN" }));
    expect(room).toEqual({
      id: roomId,
      title: "Personal training",
      description: "Training videos and materials.",
      ownerId,
      myRole: "VIEWER",
      createdAt: "2026-12-04T12:00:00.000Z",
      updatedAt: "2026-12-04T12:30:00.000Z",
    });
    expect(room).not.toHaveProperty("globalRole");
    expect(room).not.toHaveProperty("passwordHash");
  });

  it("accepts an empty description and rejects a room without a local role", () => {
    expect(parseRoom(payload({ description: "" }))?.description).toBe("");
    expect(parseRoom(payload({ myRole: "ADMIN" }))).toBeNull();
    expect(parseRoom(payload({ title: "" }))).toBeNull();
    expect(parseRoom(payload({ id: "not-a-uuid" }))).toBeNull();
  });

  it("parses an empty page without turning it into a missing response", () => {
    const list = parseRoomList({
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
    expect(list).toEqual({
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  });

  it("rejects a list when one room is not readable", () => {
    expect(
      parseRoomList({
        items: [payload(), payload({ myRole: "guest" })],
        pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
      }),
    ).toBeNull();
  });

  it("formats the updated time in UTC", () => {
    const room = parseRoom(payload()) as Room;
    expect(formatRoomTimestamp(room.updatedAt)).toBe(
      new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(
        new Date("2026-12-04T12:30:00.000Z"),
      ),
    );
  });
});
