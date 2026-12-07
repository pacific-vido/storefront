// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Room } from "@/entities/room";
import { AuthProvider, endLocalSession, refreshCurrentAccount, resetAuthSessionForTests } from "@/features/auth";
import { clearRoomNotice, queueRoomNotice } from "@/features/rooms";
import { ThemeProvider, Toaster, clearToasts } from "@/shared/ui";
import { RoomDetailsScreen } from "./room-details-screen";

const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => "/rooms/33333333-3333-4333-8333-333333333333",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children?: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

const userId = "6d5f6c1a-1c2b-4d3e-8f90-123456789abc";
const otherUserId = "22222222-2222-4222-8222-222222222222";
const roomId = "33333333-3333-4333-8333-333333333333";

function account(id = userId, role = "SUPER_ADMIN") {
  return {
    id,
    email: id === userId ? "ada@example.com" : "grace@example.com",
    displayName: id === userId ? "Ada" : "Grace",
    globalRole: role,
    emailVerified: true,
  };
}

function room(overrides: Partial<Room> = {}): Room {
  return {
    id: roomId,
    title: "Personal training",
    description: "Training videos and materials.",
    ownerId: userId,
    myRole: "OWNER",
    createdAt: "2026-12-04T12:00:00.000Z",
    updatedAt: "2026-12-04T12:30:00.000Z",
    ...overrides,
  };
}

interface Call {
  url: string;
  method: string;
  body: unknown;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

describe("room details", () => {
  const calls: Call[] = [];
  const controls = {
    user: account(),
    current: room(),
    getStatus: 200,
    patchStatus: 200,
    deleteStatus: 204,
    hangDelete: false,
    hangGet: false,
    releaseDelete: (() => undefined) as () => void,
    queue: [] as Array<(response: Response) => void>,
  };
  let shownId = roomId;

  beforeEach(() => {
    calls.length = 0;
    shownId = roomId;
    controls.user = account();
    controls.current = room();
    controls.getStatus = 200;
    controls.patchStatus = 200;
    controls.deleteStatus = 204;
    controls.hangDelete = false;
    controls.hangGet = false;
    controls.queue = [];
    clearRoomNotice();
    clearToasts();
    replace.mockReset();
    resetAuthSessionForTests();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => new AbortController().signal);
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => handle(input, init));
  });

  afterEach(() => {
    cleanup();
    resetAuthSessionForTests();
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
    if (url.pathname === `/api/rooms/${shownId}/members` && method === "GET") {
      const owner = {
        userId: controls.current.ownerId,
        displayName: controls.current.ownerId === userId ? "Ada" : "Owner",
        role: "OWNER",
        joinedAt: controls.current.createdAt,
      };
      const self =
        controls.current.myRole === "OWNER"
          ? []
          : [
              {
                userId: controls.user.id,
                displayName: controls.user.displayName,
                role: controls.current.myRole,
                joinedAt: "2026-12-05T08:00:00.000Z",
              },
            ];
      return jsonResponse(200, { items: [owner, ...self] });
    }
    if (url.pathname === `/api/rooms/${shownId}/invitations` && method === "GET") {
      return jsonResponse(200, { items: [] });
    }
    if (url.pathname === `/api/rooms/${shownId}` && method === "GET") {
      if (controls.hangGet) {
        return new Promise<Response>((resolve) => {
          controls.queue.push(resolve);
        });
      }
      if (controls.getStatus !== 200) {
        return jsonResponse(controls.getStatus, { message: "Room not found.", stack: "PrismaClientKnownRequestError" });
      }
      return jsonResponse(200, controls.current);
    }
    if (url.pathname === `/api/rooms/${shownId}` && method === "PATCH") {
      if (controls.patchStatus !== 200) {
        return jsonResponse(controls.patchStatus, { message: "Only the room owner can perform this action.", stack: "secret" });
      }
      const patch = body && typeof body === "object" ? (body as { title?: string; description?: string }) : {};
      controls.current = {
        ...controls.current,
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        updatedAt: "2026-12-04T13:00:00.000Z",
      };
      return jsonResponse(200, controls.current);
    }
    if (url.pathname === `/api/rooms/${shownId}` && method === "DELETE") {
      if (controls.hangDelete) {
        return new Promise<Response>((resolve) => {
          controls.releaseDelete = () => resolve(new Response(null, { status: 204 }));
        });
      }
      if (controls.deleteStatus !== 204) {
        return jsonResponse(controls.deleteStatus, { message: "Only the room owner can perform this action." });
      }
      return new Response(null, { status: 204 });
    }
    return jsonResponse(500, { message: "unexpected", stack: "secret" });
  }

  function renderRoom(id = roomId) {
    shownId = id;
    return render(
      <ThemeProvider>
        <Toaster />
        <AuthProvider>
          <RoomDetailsScreen roomId={id} />
        </AuthProvider>
      </ThemeProvider>,
    );
  }

  it("loads the room from the server instead of a cached card", async () => {
    renderRoom();
    expect(await screen.findByRole("heading", { name: "Personal training" })).toBeTruthy();
    expect(screen.getByText("Training videos and materials.")).toBeTruthy();
    expect(screen.getByText("Private room")).toBeTruthy();
    expect(screen.getByText("Your role:")).toBeTruthy();
    expect(screen.getAllByText("Owner").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "All rooms" }).getAttribute("href")).toBe("/rooms");
    expect(screen.getByRole("tab", { name: "Videos" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Playlists" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Members" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Settings" })).toBeTruthy();
    expect(screen.getByText("Videos not available")).toBeTruthy();
    expect(screen.getByText("Playlists not available")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Your room is ready." })).toBeNull();
    expect(screen.queryByRole("button", { name: "Upload video" })).toBeNull();
    expect(await screen.findByRole("button", { name: "Invite member" })).toBeTruthy();
    expect(await screen.findByText("1 member")).toBeTruthy();
    expect(calls.some((call) => call.method === "GET" && call.url === `/api/rooms/${roomId}`)).toBe(true);
    expect(calls.some((call) => call.url.includes("/api/admin"))).toBe(false);
  });

  it("hides owner actions for an editor, a viewer, and a super administrator viewer", async () => {
    controls.current = room({ myRole: "EDITOR", ownerId: otherUserId });
    const editor = renderRoom();
    expect((await screen.findAllByText("Editor")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Invite member" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Change to viewer" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove from room" })).toBeNull();
    expect(screen.getByRole("button", { name: "Leave room" })).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Settings" }));
    expect(screen.queryByRole("button", { name: "Edit room" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete room" })).toBeNull();
    expect(calls.some((call) => call.url.includes("/invitations"))).toBe(false);
    expect(calls.some((call) => call.method === "PATCH" || call.method === "DELETE")).toBe(false);
    editor.unmount();

    controls.user = account(userId, "SUPER_ADMIN");
    controls.current = room({ myRole: "VIEWER", ownerId: otherUserId });
    renderRoom();
    expect((await screen.findAllByText("Viewer")).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Personal training" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Invite member" })).toBeNull();
    expect(screen.getByRole("button", { name: "Leave room" })).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Settings" }));
    expect(screen.queryByRole("button", { name: "Edit room" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete room" })).toBeNull();
  });

  it("uses the same unavailable state for a missing room", async () => {
    controls.getStatus = 404;
    renderRoom("99999999-9999-4999-8999-999999999999");
    expect(await screen.findByRole("heading", { name: "Room not found or unavailable." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to rooms" }).getAttribute("href")).toBe("/rooms");
    expect(screen.queryByText("Personal training")).toBeNull();
    const roomCalls = calls.filter((call) => call.url.startsWith("/api/rooms"));
    expect(roomCalls.every((call) => call.method === "GET" && call.url === "/api/rooms/99999999-9999-4999-8999-999999999999")).toBe(
      true,
    );
  });

  it("retries a failed read and does not loop", async () => {
    controls.getStatus = 500;
    renderRoom();
    expect(await screen.findByRole("heading", { name: "This room could not be loaded" })).toBeTruthy();
    expect(screen.getByText("Something went wrong. Try again.")).toBeTruthy();
    const reads = calls.filter((call) => call.url.startsWith("/api/rooms")).length;
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(calls.filter((call) => call.url.startsWith("/api/rooms")).length).toBe(reads);
    controls.getStatus = 200;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: "Personal training" })).toBeTruthy();
  });

  it("saves a changed description and leaves an unchanged form unsent", async () => {
    renderRoom();
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Settings" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit room" }));
    const dialog = screen.getByRole("dialog");
    expect((within(dialog).getByLabelText("Room name") as HTMLInputElement).value).toBe("Personal training");
    expect((within(dialog).getByLabelText("Description") as HTMLTextAreaElement).value).toBe(
      "Training videos and materials.",
    );
    expect(within(dialog).getByRole("button", { name: "Save changes" }).hasAttribute("disabled")).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Room name"), { target: { value: "   " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(screen.getByText("Enter a room name.")).toBeTruthy();
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);

    fireEvent.change(within(dialog).getByLabelText("Room name"), { target: { value: "Personal training" } });
    fireEvent.change(within(dialog).getByLabelText("Description"), { target: { value: "" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Room updated.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({ description: "" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("Training videos and materials.")).toBeNull();
  });

  it("refreshes the role after a forbidden save", async () => {
    controls.patchStatus = 403;
    renderRoom();
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Settings" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit room" }));
    fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Room name"), { target: { value: "Strength" } });
    controls.current = room({ myRole: "VIEWER", ownerId: otherUserId });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("You do not have permission to perform this action.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Edit room" })).toBeNull());
    expect(screen.getAllByText("Viewer").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Personal training" })).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it("closes the editor when the room disappears", async () => {
    controls.patchStatus = 404;
    renderRoom();
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Settings" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit room" }));
    fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Room name"), { target: { value: "Strength" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("heading", { name: "Room not found or unavailable." })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit room" })).toBeNull();
  });

  it("cancels deletion, then leaves the room after an empty 204", async () => {
    renderRoom();
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Settings" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete room" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Delete room" }));
    controls.hangDelete = true;
    const confirm = within(screen.getByRole("dialog")).getByRole("button", { name: "Delete room" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(calls.filter((call) => call.method === "DELETE")).toHaveLength(1));
    controls.releaseDelete();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/rooms"));
  });

  it("shows a delete failure without removing the room", async () => {
    controls.deleteStatus = 500;
    renderRoom();
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Settings" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete room" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete room" }));
    expect(await screen.findByText("Something went wrong. Try again.")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Personal training", hidden: true })).toBeTruthy();
  });

  it("shows the created notice and clears the previous account", async () => {
    queueRoomNotice("Room created.");
    renderRoom();
    expect(await screen.findByText("Room created.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Personal training" })).toBeTruthy();

    controls.hangGet = true;
    controls.user = account(otherUserId, "USER");
    await refreshCurrentAccount();
    expect(screen.queryByText("Personal training")).toBeNull();
    expect(screen.queryByText("Room created.")).toBeNull();
    controls.user = account(userId, "SUPER_ADMIN");
    await refreshCurrentAccount();
    const stale = controls.queue[0];
    const current = controls.queue[1];
    if (!stale || !current) throw new Error("expected the old and new room reads");
    stale(jsonResponse(200, room({ title: "Grace room", ownerId: otherUserId, myRole: "VIEWER" })));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText("Grace room")).toBeNull();
    expect(screen.queryByText("Personal training")).toBeNull();
    current(jsonResponse(200, room({ title: "Returned room" })));
    expect(await screen.findByRole("heading", { name: "Returned room" })).toBeTruthy();
    expect(screen.queryByText("Grace room")).toBeNull();
  });

  it("removes the open room after sign-out", async () => {
    renderRoom();
    expect(await screen.findByRole("heading", { name: "Personal training" })).toBeTruthy();
    endLocalSession("session-ended");
    expect(await screen.findByText("Redirecting to sign in…")).toBeTruthy();
    expect(screen.queryByText("Personal training")).toBeNull();
  });
});
