// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, refreshCurrentAccount, resetAuthSessionForTests } from "@/features/auth";
import { clearRoomNotice, getRoomNotice } from "@/features/rooms";
import { resetInvitationTokenForTests, resetRoomMemberApiForTests } from "@/features/room-members";
import { ThemeProvider, Toaster, clearToasts } from "@/shared/ui";
import { RoomDetailsScreen } from "./room-details-screen";

const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => "/rooms/33333333-3333-4333-8333-333333333333",
}));

vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children?: React.ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

const userId = "11111111-1111-4111-8111-111111111111";
const editorId = "22222222-2222-4222-8222-222222222222";
const otherId = "66666666-6666-4666-8666-666666666666";
const roomId = "33333333-3333-4333-8333-333333333333";
const invitationId = "44444444-4444-4444-8444-444444444444";

function account(id = userId, role = "USER", emailVerified = true) {
  return {
    id,
    email: id === userId ? "ada@example.com" : "grace@example.com",
    displayName: id === userId ? "Ada" : "Grace",
    globalRole: role,
    emailVerified,
  };
}

function room(myRole: "OWNER" | "EDITOR" | "VIEWER", owner = userId) {
  return {
    id: roomId,
    title: "Personal training",
    description: "Training videos and materials.",
    ownerId: owner,
    myRole,
    createdAt: "2026-12-04T12:00:00.000Z",
    updatedAt: "2026-12-04T12:30:00.000Z",
  };
}

function member(id: string, name: string, role: "OWNER" | "EDITOR" | "VIEWER") {
  return { userId: id, displayName: name, role, joinedAt: "2026-12-04T12:00:00.000Z", email: "hidden@example.com" };
}

interface Call {
  url: string;
  method: string;
  body: unknown;
}

describe("room members", () => {
  const calls: Call[] = [];
  const controls = {
    user: account(),
    current: room("OWNER"),
    members: [member(userId, "Ada", "OWNER"), member(editorId, "Grace", "EDITOR")],
    invitations: [
      {
        id: invitationId,
        email: "viewer@example.com",
        grantedRole: "VIEWER",
        status: "PENDING",
        expiresAt: "2026-12-12T12:00:00.000Z",
        createdAt: "2026-12-05T12:00:00.000Z",
        token: "raw-token-should-not-render",
      },
    ],
    roleStatus: 200,
    removeStatus: 204,
    inviteStatus: 201,
    revokeStatus: 204,
    leaveStatus: 204,
    hangMembers: false,
    releaseMembers: (() => undefined) as (response: Response) => void,
  };

  beforeEach(() => {
    calls.length = 0;
    controls.user = account();
    controls.current = room("OWNER");
    controls.members = [member(userId, "Ada", "OWNER"), member(editorId, "Grace", "EDITOR")];
    controls.invitations = [
      {
        id: invitationId,
        email: "viewer@example.com",
        grantedRole: "VIEWER",
        status: "PENDING",
        expiresAt: "2026-12-12T12:00:00.000Z",
        createdAt: "2026-12-05T12:00:00.000Z",
        token: "raw-token-should-not-render",
      },
    ];
    controls.roleStatus = 200;
    controls.removeStatus = 204;
    controls.inviteStatus = 201;
    controls.revokeStatus = 204;
    controls.leaveStatus = 204;
    controls.hangMembers = false;
    clearRoomNotice();
    clearToasts();
    replace.mockReset();
    resetAuthSessionForTests();
    resetInvitationTokenForTests();
    resetRoomMemberApiForTests();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => new AbortController().signal);
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => handle(input, init));
  });

  afterEach(() => {
    cleanup();
    resetAuthSessionForTests();
    resetInvitationTokenForTests();
    resetRoomMemberApiForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function handle(input: RequestInfo | URL, init?: RequestInit): Promise<Response> | Response {
    const url = new URL(urlOf(input));
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : null;
    calls.push({ url: url.pathname, method, body });
    if (url.pathname === "/api/auth/refresh") {
      return jsonResponse(200, { accessToken: "memory-access-token", tokenType: "Bearer", expiresIn: 900 });
    }
    if (url.pathname === "/api/auth/me") return jsonResponse(200, controls.user);
    if (url.pathname === `/api/rooms/${roomId}/members` && method === "GET") {
      if (controls.hangMembers) {
        return new Promise<Response>((resolve) => {
          controls.releaseMembers = resolve;
        });
      }
      return jsonResponse(200, { items: controls.members });
    }
    if (url.pathname === `/api/rooms/${roomId}/members/${editorId}` && method === "PATCH") {
      if (controls.roleStatus !== 200) return jsonResponse(controls.roleStatus, { message: "Room member not found." });
      const role = body && typeof body === "object" ? (body as { role?: string }).role : "VIEWER";
      const next = member(editorId, "Grace", role === "EDITOR" ? "EDITOR" : "VIEWER");
      controls.members = controls.members.map((item) => (item.userId === editorId ? next : item));
      return jsonResponse(200, next);
    }
    if (url.pathname === `/api/rooms/${roomId}/members/${editorId}` && method === "DELETE") {
      if (controls.removeStatus === 204) return new Response(null, { status: 204 });
      const message = controls.removeStatus === 403 ? "Only the room owner can perform this action." : "Room member not found.";
      return jsonResponse(controls.removeStatus, { message });
    }
    if (url.pathname === `/api/rooms/${roomId}/invitations` && method === "GET") {
      return jsonResponse(200, { items: controls.invitations });
    }
    if (url.pathname === `/api/rooms/${roomId}/invitations` && method === "POST") {
      if (controls.inviteStatus === 503) return jsonResponse(503, { message: "Invitation email could not be sent." });
      if (controls.inviteStatus === 409) return jsonResponse(409, { message: "This person is already a member of the room." });
      return jsonResponse(201, {
        id: "55555555-5555-4555-8555-555555555555",
        email: (body as { email?: string } | null)?.email,
        grantedRole: (body as { role?: string } | null)?.role,
        status: "PENDING",
        expiresAt: "2026-12-12T12:00:00.000Z",
        createdAt: "2026-12-06T12:00:00.000Z",
        token: "created-token-should-not-render",
      });
    }
    if (url.pathname === `/api/rooms/${roomId}/invitations/${invitationId}` && method === "DELETE") {
      if (controls.revokeStatus === 204) return new Response(null, { status: 204 });
      return jsonResponse(controls.revokeStatus, { message: "Invitation not found." });
    }
    if (url.pathname === `/api/rooms/${roomId}/leave` && method === "POST") {
      if (controls.leaveStatus === 204) return new Response(null, { status: 204 });
      return jsonResponse(controls.leaveStatus, { message: "The room owner cannot leave the room." });
    }
    if (url.pathname === `/api/rooms/${roomId}` && method === "GET") return jsonResponse(200, controls.current);
    return jsonResponse(500, { message: "unexpected", stack: "secret" });
  }

  function renderRoom() {
    return render(
      <ThemeProvider>
        <Toaster />
        <AuthProvider>
          <RoomDetailsScreen roomId={roomId} />
        </AuthProvider>
      </ThemeProvider>,
    );
  }

  it("changes a role only after confirmation and never offers it for the owner", async () => {
    renderRoom();
    expect(await screen.findByRole("button", { name: "Actions for Grace" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Actions for Ada" })).toBeNull();
    expect(screen.queryByText("hidden@example.com")).toBeNull();
    expect(screen.queryByText("raw-token-should-not-render")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Actions for Grace" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Change to viewer" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/Current role:/).textContent).toContain("Editor");
    expect(within(dialog).getByText(/New role:/).textContent).toContain("Viewer");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Actions for Grace" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Change to viewer" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Change role" }));
    expect(await screen.findByText("Role updated.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({ role: "VIEWER" });
    expect(screen.getByRole("button", { name: "Actions for Grace" }).closest("li")?.textContent).toContain("Viewer");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("removes a member on 204 and keeps them when the server refuses", async () => {
    renderRoom();
    fireEvent.click(await screen.findByRole("button", { name: "Actions for Grace" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove from room" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Actions for Grace" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove from room" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove member" }));
    expect(await screen.findByText("Member removed.")).toBeTruthy();
    expect(screen.queryByText("Grace")).toBeNull();
    expect(screen.getByText("1 member")).toBeTruthy();
    expect(calls.filter((call) => call.method === "DELETE" && call.url.endsWith(`/members/${editorId}`))).toHaveLength(1);

    controls.removeStatus = 403;
    controls.members = [member(userId, "Ada", "OWNER"), member(editorId, "Grace", "EDITOR")];
    cleanup();
    renderRoom();
    fireEvent.click(await screen.findByRole("button", { name: "Actions for Grace" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove from room" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove member" }));
    expect(await screen.findByText("You do not have permission to perform this action.")).toBeTruthy();
    expect(screen.getByText("Grace")).toBeTruthy();
  });

  it("drops a member the server no longer has", async () => {
    controls.removeStatus = 404;
    renderRoom();
    fireEvent.click(await screen.findByRole("button", { name: "Actions for Grace" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove from room" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove member" }));
    expect(await screen.findByText("This member is no longer in the room.")).toBeTruthy();
    expect(screen.queryByText("Grace")).toBeNull();
  });

  it("sends an invitation and does not claim success when email delivery fails", async () => {
    controls.invitations = [];
    renderRoom();
    fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send invitation" }));
    expect(screen.getByText("Enter an email address.")).toBeTruthy();
    expect(screen.getByText("Choose a role.")).toBeTruthy();
    expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/invitations"))).toBe(false);

    fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Email"), { target: { value: "not-an-email" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("radio", { name: "Viewer" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send invitation" }));
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/invitations"))).toBe(false);

    fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Email"), { target: { value: "New@Example.com" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send invitation" }));
    const notifications = await screen.findByRole("region", { name: "Notifications" });
    expect(within(notifications).getByText("Invitation sent.")).toBeTruthy();
    expect(screen.getAllByText("Invitation sent.")).toHaveLength(1);
    expect(screen.getByText("new@example.com")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("created-token-should-not-render")).toBeNull();
    expect(calls.find((call) => call.method === "POST" && call.url.endsWith("/invitations"))?.body).toEqual({
      email: "new@example.com",
      role: "VIEWER",
    });

    controls.inviteStatus = 503;
    clearRoomNotice();
    fireEvent.click(screen.getByRole("button", { name: "Invite member" }));
    fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Email"), { target: { value: "other@example.com" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("radio", { name: "Editor" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send invitation" }));
    expect(await screen.findByText("The invitation email could not be sent, so the invitation was not created.")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.queryByText("other@example.com")).toBeNull();
    expect(getRoomNotice()).not.toBe("Invitation sent.");
  });

  it("revokes a pending invitation and shows an empty list", async () => {
    renderRoom();
    expect(await screen.findByText("viewer@example.com")).toBeTruthy();
    expect(screen.queryByText("raw-token-should-not-render")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Revoke invitation" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(calls.some((call) => call.method === "DELETE" && call.url.includes("/invitations/"))).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Revoke invitation" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Revoke invitation" }));
    expect(await screen.findByText("Invitation revoked.")).toBeTruthy();
    expect(screen.queryByText("viewer@example.com")).toBeNull();
    expect(screen.getByText("No pending invitations.")).toBeTruthy();
  });

  it("lets an editor leave and blocks member administration", async () => {
    controls.user = account(editorId, "USER");
    controls.current = room("EDITOR", userId);
    controls.members = [member(userId, "Ada", "OWNER"), member(editorId, "Grace", "EDITOR")];
    renderRoom();
    expect(await screen.findByRole("button", { name: "Leave room" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Invite member" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Actions for Ada" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Actions for Grace" })).toBeNull();
    expect(screen.queryByText("Pending invitations")).toBeNull();
    expect(calls.some((call) => call.url.includes("/invitations"))).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Leave room" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(calls.some((call) => call.url.endsWith("/leave"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Leave room" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Leave room" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/rooms"));
    expect(getRoomNotice()).toBe("Room left.");
    expect(calls.filter((call) => call.url.endsWith("/leave"))).toHaveLength(1);
    expect(calls.some((call) => call.method === "PATCH" || call.method === "DELETE")).toBe(false);
  });

  it("lets a viewer leave and does not expose owner actions to a super administrator viewer", async () => {
    controls.user = account(editorId, "SUPER_ADMIN");
    controls.current = room("VIEWER", userId);
    controls.members = [member(userId, "Ada", "OWNER"), member(editorId, "Grace", "VIEWER")];
    renderRoom();
    expect(await screen.findByRole("button", { name: "Leave room" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Invite member" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Actions for Grace" })).toBeNull();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Settings" }));
    expect(screen.queryByRole("button", { name: "Edit room" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete room" })).toBeNull();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Members" }));
    fireEvent.click(await screen.findByRole("button", { name: "Leave room" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Leave room" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/rooms"));
    expect(calls.some((call) => call.url.includes("/invitations") || call.method === "PATCH" || call.method === "DELETE")).toBe(false);
  });

  it("ignores a stale member list from the previous account", async () => {
    controls.hangMembers = true;
    renderRoom();
    expect(await screen.findByText("Loading members…")).toBeTruthy();
    const releaseFirst = controls.releaseMembers;
    controls.user = account(otherId, "USER");
    controls.current = room("VIEWER", userId);
    await refreshCurrentAccount();
    expect(screen.queryByText("Grace")).toBeNull();
    releaseFirst(jsonResponse(200, { items: [member(otherId, "Stale member", "OWNER")] }));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText("Stale member")).toBeNull();
  });
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}
