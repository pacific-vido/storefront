import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAccessToken } from "@/shared";
import { buildRoomsPath, createRoom, deleteRoom, getRoom, listRooms, roomPath, updateRoom } from "./rooms-api";

const roomId = "6d5f6c1a-1c2b-4d3e-8f90-123456789abc";
const ownerId = "11111111-1111-4111-8111-111111111111";

const room = {
  id: roomId,
  title: "Personal training",
  description: "Training videos and materials.",
  ownerId,
  myRole: "OWNER",
  createdAt: "2026-12-04T12:00:00.000Z",
  updatedAt: "2026-12-04T12:30:00.000Z",
  passwordHash: "secret-hash",
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

describe("rooms paths", () => {
  it("serializes scope, search, page, and limit without a second /api prefix", () => {
    const path = buildRoomsPath({ page: 2, limit: 20, search: "  training  ", scope: "shared" });
    const url = new URL(path, "http://localhost:3000");
    expect(url.pathname).toBe("/api/rooms");
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("limit")).toBe("20");
    expect(url.searchParams.get("search")).toBe("training");
    expect(url.searchParams.get("scope")).toBe("shared");
    expect(path.startsWith("/api/api")).toBe(false);
    expect(buildRoomsPath({ page: 1, limit: 500, scope: "all" })).toContain("limit=100");
    expect(buildRoomsPath({ search: "   ", scope: "owned" })).toBe("/api/rooms?scope=owned");
    expect(new URL(buildRoomsPath({ search: "100%_\\", scope: "all" }), "http://localhost:3000").searchParams.get("search")).toBe(
      "100%_\\",
    );
    expect(roomPath(roomId)).toBe(`/api/rooms/${roomId}`);
  });
});

describe("rooms requests", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    setAccessToken("memory-access-token");
  });

  afterEach(() => {
    setAccessToken(null);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("lists, reads, creates, and updates without keeping secret fields", async () => {
    const calls: Array<{ url: string; method: string; body: unknown; authorization: string | null }> = [];
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlOf(input);
      const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : null;
      calls.push({
        url,
        method: init?.method ?? "GET",
        body,
        authorization: new Headers(init?.headers).get("Authorization"),
      });
      if (init?.method === "POST") return jsonResponse(201, { ...room, title: "Strength" });
      if (init?.method === "PATCH") return jsonResponse(200, { ...room, title: "Strength" });
      if (url.endsWith(`/api/rooms/${roomId}`)) return jsonResponse(200, room);
      return jsonResponse(200, {
        items: [room],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });
    });

    const list = await listRooms({ page: 1, limit: 20, search: "training", scope: "all" });
    expect(list.items[0]?.title).toBe("Personal training");
    expect(list.items[0]).not.toHaveProperty("passwordHash");
    const loaded = await getRoom(roomId);
    expect(loaded.myRole).toBe("OWNER");
    const created = await createRoom({ title: "Strength", description: "Notes" });
    expect(created.title).toBe("Strength");
    const updated = await updateRoom(roomId, { title: "Strength" });
    expect(updated.title).toBe("Strength");

    expect(calls.map((call) => call.authorization)).toEqual([
      "Bearer memory-access-token",
      "Bearer memory-access-token",
      "Bearer memory-access-token",
      "Bearer memory-access-token",
    ]);
    expect(calls[2]?.body).toEqual({ title: "Strength", description: "Notes" });
    expect(calls[2]?.body).not.toHaveProperty("ownerId");
    expect(calls[3]?.body).toEqual({ title: "Strength" });
    expect(calls[0]?.url).toContain("scope=all");
    expect(calls[0]?.url).toContain("search=training");
  });

  it("accepts delete only as an empty 204", async () => {
    const json = vi.spyOn(Response.prototype, "json");
    vi.stubGlobal("fetch", () => new Response(null, { status: 204 }));
    await expect(deleteRoom(roomId)).resolves.toBeUndefined();
    expect(json).not.toHaveBeenCalled();

    vi.stubGlobal("fetch", () => jsonResponse(200, room));
    await expect(deleteRoom(roomId)).rejects.toMatchObject({ kind: "server" });
  });

  it("does not call the network for an empty update", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(updateRoom(roomId, {})).rejects.toMatchObject({ kind: "validation" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("preserves not-found, forbidden, and validation errors", async () => {
    vi.stubGlobal("fetch", () => jsonResponse(404, { message: "Room not found.", stack: "PrismaClientKnownRequestError" }));
    await expect(getRoom(roomId)).rejects.toMatchObject({ kind: "not-found", status: 404 });

    vi.stubGlobal("fetch", () => jsonResponse(403, { message: "Only the room owner can perform this action." }));
    await expect(updateRoom(roomId, { title: "Strength" })).rejects.toMatchObject({ kind: "forbidden", status: 403 });

    vi.stubGlobal("fetch", () => jsonResponse(400, { message: "title is invalid" }));
    await expect(createRoom({ title: "Strength" })).rejects.toMatchObject({ kind: "validation", status: 400 });

    vi.stubGlobal("fetch", () => jsonResponse(200, { id: roomId }));
    await expect(getRoom(roomId)).rejects.toMatchObject({ kind: "server" });

    vi.stubGlobal("fetch", () => jsonResponse(200, room));
    await expect(createRoom({ title: "Strength" })).rejects.toMatchObject({ kind: "server", status: 200 });
  });
});
