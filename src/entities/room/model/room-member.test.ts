import { describe, expect, it } from "vitest";
import {
  orderRoomInvitations,
  orderRoomMembers,
  parseRoomInvitation,
  parseRoomInvitationList,
  parseRoomMember,
  parseRoomMemberList,
} from "./room-member";

const ownerId = "11111111-1111-4111-8111-111111111111";
const editorId = "22222222-2222-4222-8222-222222222222";
const invitationId = "33333333-3333-4333-8333-333333333333";

describe("room member parser", () => {
  it("keeps the public member fields and drops email and secrets", () => {
    const member = parseRoomMember({
      userId: editorId,
      displayName: "Grace Hopper",
      role: "EDITOR",
      joinedAt: "2026-12-05T08:00:00.000Z",
      email: "grace@example.com",
      globalRole: "SUPER_ADMIN",
      passwordHash: "secret-hash",
      token: "raw-token",
    });
    expect(member).toEqual({
      userId: editorId,
      displayName: "Grace Hopper",
      role: "EDITOR",
      joinedAt: "2026-12-05T08:00:00.000Z",
    });
    expect(member).not.toHaveProperty("email");
    expect(member).not.toHaveProperty("token");
    expect(member).not.toHaveProperty("passwordHash");
  });

  it("puts the owner first and rejects a member without a local role", () => {
    const items = parseRoomMemberList({
      items: [
        { userId: editorId, displayName: "Grace", role: "EDITOR", joinedAt: "2026-12-05T08:00:00.000Z" },
        { userId: ownerId, displayName: "Ada", role: "OWNER", joinedAt: "2026-12-04T12:00:00.000Z" },
      ],
    });
    expect(items?.map((item) => item.role)).toEqual(["OWNER", "EDITOR"]);
    expect(parseRoomMemberList({ items: [{ userId: editorId, displayName: "Grace", role: "ADMIN", joinedAt: "2026-12-05T08:00:00.000Z" }] })).toBeNull();
    expect(orderRoomMembers([])).toEqual([]);
  });
});

describe("room invitation parser", () => {
  it("keeps a pending invitation and drops the raw token", () => {
    const invitation = parseRoomInvitation({
      id: invitationId,
      email: "grace@example.com",
      grantedRole: "VIEWER",
      status: "PENDING",
      expiresAt: "2026-12-12T12:00:00.000Z",
      createdAt: "2026-12-05T12:00:00.000Z",
      token: "raw-token",
      tokenHash: "hash",
    });
    expect(invitation).toEqual({
      id: invitationId,
      email: "grace@example.com",
      grantedRole: "VIEWER",
      status: "PENDING",
      expiresAt: "2026-12-12T12:00:00.000Z",
      createdAt: "2026-12-05T12:00:00.000Z",
    });
    expect(invitation).not.toHaveProperty("token");
    expect(invitation).not.toHaveProperty("tokenHash");
  });

  it("rejects an owner grant, a used invitation, and sorts newest first", () => {
    expect(
      parseRoomInvitation({
        id: invitationId,
        email: "ada@example.com",
        grantedRole: "OWNER",
        status: "PENDING",
        expiresAt: "2026-12-12T12:00:00.000Z",
        createdAt: "2026-12-05T12:00:00.000Z",
      }),
    ).toBeNull();
    expect(
      parseRoomInvitationList({
        items: [
          {
            id: invitationId,
            email: "grace@example.com",
            grantedRole: "EDITOR",
            status: "ACCEPTED",
            expiresAt: "2026-12-12T12:00:00.000Z",
            createdAt: "2026-12-05T12:00:00.000Z",
          },
        ],
      }),
    ).toBeNull();
    const older = "44444444-4444-4444-8444-444444444444";
    const newer = "55555555-5555-4555-8555-555555555555";
    const ordered = orderRoomInvitations([
      invitation(older, "2026-12-01T00:00:00.000Z"),
      invitation(newer, "2026-12-06T00:00:00.000Z"),
    ]);
    expect(ordered.map((item) => item.id)).toEqual([newer, older]);
  });
});

function invitation(id: string, createdAt: string) {
  return {
    id,
    email: "grace@example.com",
    grantedRole: "EDITOR" as const,
    status: "PENDING" as const,
    expiresAt: "2026-12-12T12:00:00.000Z",
    createdAt,
  };
}
