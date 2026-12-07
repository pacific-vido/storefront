import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAccessToken } from "@/shared";
import {
  acceptInvitationPath,
  acceptRoomInvitation,
  createRoomInvitation,
  leaveRoom,
  listRoomInvitations,
  listRoomMembers,
  removeRoomMember,
  resetRoomMemberApiForTests,
  revokeRoomInvitation,
  roomInvitationPath,
  roomInvitationsPath,
  roomLeavePath,
  roomMemberPath,
  roomMembersPath,
  updateRoomMemberRole,
} from "./members-api";

const roomId = "33333333-3333-4333-8333-333333333333";
const userId = "22222222-2222-4222-8222-222222222222";
const invitationId = "44444444-4444-4444-8444-444444444444";
const token = "b".repeat(43);

const member = {
  userId,
  displayName: "Grace",
  role: "EDITOR",
  joinedAt: "2026-12-05T08:00:00.000Z",
  email: "grace@example.com",
};

const invitation = {
  id: invitationId,
  email: "grace@example.com",
  grantedRole: "EDITOR",
  status: "PENDING",
  expiresAt: "2026-12-12T12:00:00.000Z",
  createdAt: "2026-12-05T12:00:00.000Z",
  token: "raw-token",
  tokenHash: "hash",
};

const room = {
  id: roomId,
  title: "Personal training",
  description: "Notes",
  ownerId: "11111111-1111-4111-8111-111111111111",
  myRole: "EDITOR",
  createdAt: "2026-12-04T12:00:00.000Z",
  updatedAt: "2026-12-05T12:00:00.000Z",
  token,
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function empty(status: number): Response {
  return new Response(null, { status });
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

describe("room member paths", () => {
  it("builds member, invitation, leave, and accept paths once", () => {
    expect(roomMembersPath(roomId)).toBe(`/api/rooms/${roomId}/members`);
    expect(roomMemberPath(roomId, userId)).toBe(`/api/rooms/${roomId}/members/${userId}`);
    expect(roomLeavePath(roomId)).toBe(`/api/rooms/${roomId}/leave`);
    expect(roomInvitationsPath(roomId)).toBe(`/api/rooms/${roomId}/invitations`);
    expect(roomInvitationPath(roomId, invitationId)).toBe(`/api/rooms/${roomId}/invitations/${invitationId}`);
    expect(acceptInvitationPath()).toBe("/api/rooms/invitations/accept");
    expect(roomMembersPath("a/b")).toBe("/api/rooms/a%2Fb/members");
  });
});

describe("room member requests", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    setAccessToken("memory-access-token");
    resetRoomMemberApiForTests();
  });

  afterEach(() => {
    setAccessToken(null);
    resetRoomMemberApiForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("lists members, changes a role, and removes a member on 204", async () => {
    const calls: Array<{ url: string; method: string; body: unknown; authorization: string | null }> = [];
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(urlOf(input));
      calls.push({
        url: `${url.pathname}${url.search}`,
        method: init?.method ?? "GET",
        body: init?.body ? (JSON.parse(String(init.body)) as unknown) : null,
        authorization: new Headers(init?.headers).get("Authorization"),
      });
      if (init?.method === "PATCH") return jsonResponse(200, { ...member, role: "VIEWER" });
      if (init?.method === "DELETE") return empty(204);
      return jsonResponse(200, { items: [member] });
    });

    const listed = await listRoomMembers(roomId);
    expect(listed[0]?.displayName).toBe("Grace");
    expect(listed[0]).not.toHaveProperty("email");
    const updated = await updateRoomMemberRole(roomId, userId, "VIEWER");
    expect(updated.role).toBe("VIEWER");
    await removeRoomMember(roomId, userId);

    expect(calls.map((call) => call.authorization)).toEqual([
      "Bearer memory-access-token",
      "Bearer memory-access-token",
      "Bearer memory-access-token",
    ]);
    expect(calls[1]).toMatchObject({ method: "PATCH", body: { role: "VIEWER" } });
    expect(calls[2]).toMatchObject({ method: "DELETE", body: null });
  });

  it("leaves a room and revokes an invitation only on an empty 204", async () => {
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") return empty(204);
      return empty(204);
    });
    await leaveRoom(roomId);
    await revokeRoomInvitation(roomId, invitationId);
  });

  it("rejects a delete that is not an empty 204", async () => {
    vi.stubGlobal("fetch", () => jsonResponse(200, { ok: true }));
    await expect(removeRoomMember(roomId, userId)).rejects.toMatchObject({ kind: "server" });
    await expect(leaveRoom(roomId)).rejects.toMatchObject({ kind: "server" });
    await expect(revokeRoomInvitation(roomId, invitationId)).rejects.toMatchObject({ kind: "server" });
  });

  it("creates an invitation from 201 and drops the token", async () => {
    vi.stubGlobal("fetch", (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body))).toEqual({ email: "grace@example.com", role: "EDITOR" });
      return jsonResponse(201, invitation);
    });
    const created = await createRoomInvitation(roomId, { email: "grace@example.com", role: "EDITOR" });
    expect(created.email).toBe("grace@example.com");
    expect(created).not.toHaveProperty("token");
    expect(created).not.toHaveProperty("tokenHash");
  });

  it("does not treat a non-201 create as success", async () => {
    vi.stubGlobal("fetch", () => jsonResponse(200, invitation));
    await expect(createRoomInvitation(roomId, { email: "grace@example.com", role: "VIEWER" })).rejects.toMatchObject({
      kind: "server",
    });
  });

  it("lists invitations and surfaces 403, 404, and 409", async () => {
    vi.stubGlobal("fetch", () => jsonResponse(200, { items: [invitation] }));
    const items = await listRoomInvitations(roomId);
    expect(items).toHaveLength(1);
    expect(items[0]).not.toHaveProperty("token");

    vi.stubGlobal("fetch", () => jsonResponse(403, { message: "Only the room owner can perform this action." }));
    await expect(listRoomInvitations(roomId)).rejects.toMatchObject({ kind: "forbidden", status: 403 });

    vi.stubGlobal("fetch", () => jsonResponse(404, { message: "Room member not found." }));
    await expect(updateRoomMemberRole(roomId, userId, "EDITOR")).rejects.toMatchObject({ kind: "not-found", status: 404 });

    vi.stubGlobal("fetch", () => jsonResponse(409, { message: "The room owner cannot be invited." }));
    await expect(createRoomInvitation(roomId, { email: "ada@example.com", role: "VIEWER" })).rejects.toMatchObject({
      kind: "conflict",
      status: 409,
    });
  });

  it("accepts an invitation once and returns the room without the token", async () => {
    let posts = 0;
    vi.stubGlobal("fetch", (_input: RequestInfo | URL, init?: RequestInit) => {
      posts += 1;
      expect(JSON.parse(String(init?.body))).toEqual({ token });
      return jsonResponse(200, room);
    });
    const [first, second] = await Promise.all([acceptRoomInvitation(token), acceptRoomInvitation(token)]);
    expect(first.id).toBe(roomId);
    expect(first).not.toHaveProperty("token");
    expect(second.myRole).toBe("EDITOR");
    expect(posts).toBe(1);
  });

  it("does not post a malformed invitation token", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(acceptRoomInvitation("short")).rejects.toMatchObject({ kind: "validation" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports an invalid invitation as validation", async () => {
    vi.stubGlobal("fetch", () => jsonResponse(400, { message: "Invitation is invalid or has expired." }));
    await expect(acceptRoomInvitation(token)).rejects.toMatchObject({
      kind: "validation",
      status: 400,
      serverMessage: "Invitation is invalid or has expired.",
    });
  });
});
