// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Room, RoomRole } from "@/entities/room";
import { AuthProvider, endLocalSession, refreshCurrentAccount, resetAuthSessionForTests } from "@/features/auth";
import { clearRoomNotice, queueRoomNotice } from "@/features/rooms";
import { ThemeProvider, Toaster, clearToasts } from "@/shared/ui";
import { RoomsListScreen } from "./rooms-list-screen";

const push = vi.hoisted(() => vi.fn());
const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push }),
  usePathname: () => "/rooms",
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
const ownerId = "11111111-1111-4111-8111-111111111111";

function account(id = userId, role = "USER") {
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
    id: "33333333-3333-4333-8333-333333333333",
    title: "Personal training",
    description: "Training videos and materials.",
    ownerId,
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

function listBody(items: Room[], page: number, limit: number, total = items.length) {
  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

describe("rooms list", () => {
  const calls: Call[] = [];
  const rooms: Room[] = [];
  const controls = {
    user: account(),
    listStatus: 200,
    createStatus: 201,
    mutationStatus: 200,
    hangList: false,
    hangCreate: false,
    ignoreSearch: false,
    refreshFailuresAfter: 0,
    releaseCreate: (() => undefined) as (value?: unknown) => void,
    queue: [] as Array<(response: Response) => void>,
  };
  let refreshCount = 0;

  beforeEach(() => {
    clearRoomNotice();
    clearToasts();
    calls.length = 0;
    rooms.splice(0, rooms.length, room());
    controls.user = account();
    controls.listStatus = 200;
    controls.createStatus = 201;
    controls.mutationStatus = 200;
    controls.hangList = false;
    controls.hangCreate = false;
    controls.ignoreSearch = false;
    controls.refreshFailuresAfter = 0;
    controls.queue = [];
    refreshCount = 0;
    push.mockReset();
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
    calls.push({ url: `${url.pathname}${url.search}`, method, body });
    if (url.pathname === "/api/auth/refresh") {
      refreshCount += 1;
      if (controls.refreshFailuresAfter > 0 && refreshCount > controls.refreshFailuresAfter) {
        return jsonResponse(401, { message: "Unauthorized" });
      }
      return jsonResponse(200, { accessToken: "memory-access-token", tokenType: "Bearer", expiresIn: 900 });
    }
    if (url.pathname === "/api/auth/me") return jsonResponse(200, controls.user);
    if (url.pathname === "/api/rooms" && method === "GET") return handleList(url);
    if (url.pathname === "/api/rooms" && method === "POST") return handleCreate(body);
    const match = url.pathname.match(/^\/api\/rooms\/([^/]+)$/);
    if (match && method === "PATCH") return handlePatch(decodeURIComponent(match[1] ?? ""), body);
    if (match && method === "DELETE") return handleDelete(decodeURIComponent(match[1] ?? ""));
    return jsonResponse(500, { message: "PrismaClientKnownRequestError", stack: "secret" });
  }

  function handleList(url: URL): Promise<Response> | Response {
    if (controls.hangList) {
      return new Promise<Response>((resolve) => {
        controls.queue.push(resolve);
      });
    }
    if (controls.listStatus !== 200) {
      return jsonResponse(controls.listStatus, { message: "Room could not be read", stack: "secret stack" });
    }
    const page = Number(url.searchParams.get("page") ?? "1");
    const limit = Number(url.searchParams.get("limit") ?? "20");
    const search = url.searchParams.get("search") ?? "";
    const scope = url.searchParams.get("scope") ?? "all";
    if (controls.ignoreSearch && search) {
      return jsonResponse(200, listBody([room({ id: "44444444-4444-4444-8444-444444444444", title: "From server" })], 1, limit, 1));
    }
    const filtered = rooms.filter((item) => {
      if (search && !item.title.toLowerCase().includes(search.toLowerCase())) return false;
      if (scope === "owned") return item.myRole === "OWNER";
      if (scope === "shared") return item.myRole !== "OWNER";
      return true;
    });
    const start = (page - 1) * limit;
    return jsonResponse(200, listBody(filtered.slice(start, start + limit), page, limit, filtered.length));
  }

  function handleCreate(body: unknown): Promise<Response> | Response {
    if (controls.hangCreate) {
      return new Promise<Response>((resolve) => {
        controls.releaseCreate = () => resolve(jsonResponse(201, createdFrom(body)));
      });
    }
    if (controls.createStatus !== 201) {
      return jsonResponse(controls.createStatus, { message: "title is invalid", stack: "secret" });
    }
    const created = createdFrom(body);
    rooms.unshift(created);
    return jsonResponse(201, created);
  }

  function createdFrom(body: unknown): Room {
    const record = body && typeof body === "object" ? (body as { title?: string; description?: string }) : {};
    return room({
      id: "55555555-5555-4555-8555-555555555555",
      title: record.title ?? "",
      description: record.description ?? "",
      myRole: "OWNER",
      ownerId: controls.user.id,
    });
  }

  function handlePatch(id: string, body: unknown): Response {
    if (controls.mutationStatus >= 400) {
      return jsonResponse(controls.mutationStatus, { message: "Only the room owner can perform this action.", stack: "secret" });
    }
    const current = rooms.find((item) => item.id === id) ?? rooms[0];
    if (!current) return jsonResponse(404, { message: "Room not found." });
    const patch = body && typeof body === "object" ? (body as { title?: string; description?: string }) : {};
    const updated = {
      ...current,
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.description !== undefined ? { description: patch.description } : {}),
      updatedAt: "2026-12-04T13:00:00.000Z",
    };
    const index = rooms.findIndex((item) => item.id === id);
    if (index >= 0) rooms[index] = updated;
    return jsonResponse(200, updated);
  }

  function handleDelete(id: string): Response {
    if (controls.mutationStatus >= 400) {
      return jsonResponse(controls.mutationStatus, { message: "Only the room owner can perform this action." });
    }
    const index = rooms.findIndex((item) => item.id === id);
    if (index >= 0) rooms.splice(index, 1);
    return new Response(null, { status: 204 });
  }

  function renderList() {
    return render(
      <ThemeProvider>
        <Toaster />
        <AuthProvider>
          <RoomsListScreen />
        </AuthProvider>
      </ThemeProvider>,
    );
  }

  it("loads rooms from the server and shows the local role", async () => {
    rooms.splice(
      0,
      rooms.length,
      room({ title: "Owned room" }),
      room({
        id: "44444444-4444-4444-8444-444444444444",
        title: "Edited room",
        description: "",
        myRole: "EDITOR",
        ownerId: otherUserId,
      }),
      room({
        id: "66666666-6666-4666-8666-666666666666",
        title: "Viewed room",
        myRole: "VIEWER",
        ownerId: otherUserId,
      }),
    );
    renderList();
    expect(await screen.findByRole("heading", { name: "Rooms" })).toBeTruthy();
    expect(screen.getByText("Your private spaces for sharing and organizing videos.")).toBeTruthy();
    expect(await screen.findByRole("link", { name: "Owned room" })).toBeTruthy();
    expect(screen.getByText("Edited room")).toBeTruthy();
    expect(screen.getByText("Viewed room")).toBeTruthy();
    expect(screen.getAllByText("Private").length).toBe(3);
    expect(screen.getByText("Owner")).toBeTruthy();
    expect(screen.getByText("Editor")).toBeTruthy();
    expect(screen.getByText("Viewer")).toBeTruthy();
    const listCall = calls.find((call) => call.method === "GET" && call.url.startsWith("/api/rooms"));
    expect(listCall?.url).toContain("scope=all");
    expect(listCall?.url).toContain("page=1");
    expect(listCall?.url).toContain("limit=20");
    expect(screen.getByRole("list").className).toContain("@min-[40rem]:grid-cols-2");
    expect(screen.getByRole("list").className).toContain("@min-[80rem]:grid-cols-4");
    const owned = screen.getByRole("link", { name: "Owned room" });
    expect(owned.getAttribute("href")).toBe("/rooms/33333333-3333-4333-8333-333333333333");
    expect(owned.className).toContain("break-words");
    expect(owned.querySelector("button")).toBeNull();
    expect(screen.getByRole("button", { name: "Actions for Owned room" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Actions for Edited room" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Actions for Viewed room" })).toBeNull();
  });

  it("hides owner actions from a super administrator who is only a viewer", async () => {
    controls.user = account(userId, "SUPER_ADMIN");
    rooms.splice(0, rooms.length, room({ title: "Watched room", myRole: "VIEWER" satisfies RoomRole, ownerId: otherUserId }));
    renderList();
    expect(await screen.findByText("Watched room")).toBeTruthy();
    expect(screen.getByText("Viewer")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Actions for Watched room" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit room" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Delete room" })).toBeNull();
  });

  it("shows an empty state without pretending a room exists", async () => {
    rooms.splice(0, rooms.length);
    renderList();
    expect(await screen.findByRole("heading", { name: "No rooms yet." })).toBeTruthy();
    expect(screen.getByText("Create your first private room to get started.")).toBeTruthy();
    expect(screen.queryByText("Page 1 of 0")).toBeNull();
    expect(screen.queryByText("Personal training")).toBeNull();
  });

  it("shows a shared empty state and a search miss separately from an error", async () => {
    rooms.splice(0, rooms.length, room());
    renderList();
    expect(await screen.findByText("Personal training")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Shared with me" }));
    expect(await screen.findByRole("heading", { name: "No shared rooms yet." })).toBeTruthy();
    expect(screen.getByText("Rooms you are invited to will appear here.")).toBeTruthy();
    expect(calls.some((call) => call.url.includes("scope=shared") && call.url.includes("page=1"))).toBe(true);

    fireEvent.change(screen.getByLabelText("Search rooms"), { target: { value: "  missing  " } });
    expect(await screen.findByRole("heading", { name: "No rooms found." })).toBeTruthy();
    expect(screen.getByText("Try a different search.")).toBeTruthy();
    expect(calls.some((call) => call.url.includes("search=missing") && call.url.includes("scope=shared"))).toBe(true);
  });

  it("debounces a trimmed search, resets the page, and drops a stale response", async () => {
    rooms.splice(
      0,
      rooms.length,
      ...Array.from({ length: 25 }, (_, index) =>
        room({
          id: `77777777-7777-4777-8777-${String(index).padStart(12, "0")}`,
          title: `Room ${index}`,
        }),
      ),
    );
    renderList();
    expect(await screen.findByText("Room 0")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(calls.some((call) => call.url.includes("page=2"))).toBe(true));
    expect(screen.queryByText("Room 0")).toBeNull();
    expect(await screen.findByText("Room 20")).toBeTruthy();

    controls.hangList = true;
    fireEvent.change(screen.getByLabelText("Search rooms"), { target: { value: "  one  " } });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(calls.some((call) => call.url.includes("search=one"))).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(calls.some((call) => call.url.includes("search=one") && call.url.includes("page=1"))).toBe(true);

    fireEvent.change(screen.getByLabelText("Search rooms"), { target: { value: "room 2" } });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(controls.queue.length).toBeGreaterThanOrEqual(2);
    const first = controls.queue[0];
    const second = controls.queue[1];
    if (!first || !second) throw new Error("expected two list requests");
    first(jsonResponse(200, listBody([room({ title: "Stale room" })], 1, 20, 1)));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText("Stale room")).toBeNull();
    second(jsonResponse(200, listBody([room({ id: "88888888-8888-4888-8888-888888888888", title: "Room 2" })], 1, 20, 1)));
    expect(await screen.findByText("Room 2")).toBeTruthy();
    expect(screen.queryByText("Stale room")).toBeNull();
  });

  it("renders the server page instead of filtering the current page", async () => {
    controls.ignoreSearch = true;
    renderList();
    expect(await screen.findByText("Personal training")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Search rooms"), { target: { value: "alpha" } });
    expect(await screen.findByText("From server")).toBeTruthy();
    expect(screen.queryByText("Personal training")).toBeNull();
  });

  it("can clear a search and page through results", async () => {
    rooms.splice(
      0,
      rooms.length,
      ...Array.from({ length: 21 }, (_, index) =>
        room({
          id: `99999999-9999-4999-8999-${String(index).padStart(12, "0")}`,
          title: index === 20 ? "Last room" : `Listed ${index}`,
        }),
      ),
    );
    renderList();
    expect(await screen.findByText("21 rooms")).toBeTruthy();
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Search rooms"), { target: { value: "last" } });
    expect(await screen.findByText("Last room")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(await screen.findByText("Listed 0")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "My rooms" }));
    await waitFor(() => expect(calls.some((call) => call.url.includes("scope=owned") && call.url.includes("page=1"))).toBe(true));
  });

  it("shows an error with retry and does not keep asking", async () => {
    controls.listStatus = 500;
    renderList();
    expect(await screen.findByRole("heading", { name: "Rooms could not be loaded" })).toBeTruthy();
    expect(screen.getByText("Something went wrong. Try again.")).toBeTruthy();
    expect(screen.queryByText("Personal training")).toBeNull();
    const before = calls.filter((call) => call.url.startsWith("/api/rooms")).length;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls.filter((call) => call.url.startsWith("/api/rooms")).length).toBe(before);
    controls.listStatus = 200;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Personal training")).toBeTruthy();
  });

  it("sends a forbidden list error without ending the session", async () => {
    controls.listStatus = 403;
    renderList();
    expect(await screen.findByText("You do not have permission to perform this action.")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Rooms" })).toBeTruthy();
  });

  it("opens login when the session cannot be refreshed", async () => {
    controls.listStatus = 401;
    controls.refreshFailuresAfter = 1;
    renderList();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("Personal training")).toBeNull();
  });

  it("validates a new room, trims it, and blocks a second submit", async () => {
    renderList();
    expect(await screen.findByText("Personal training")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Create room" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Create room" }));
    expect(screen.getByText("Enter a room name.")).toBeTruthy();
    expect(calls.some((call) => call.method === "POST" && call.url.startsWith("/api/rooms"))).toBe(false);

    fireEvent.change(within(dialog).getByLabelText("Room name"), { target: { value: "a".repeat(81) } });
    fireEvent.change(within(dialog).getByLabelText("Description"), { target: { value: "b".repeat(401) } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create room" }));
    expect(screen.getByText("Room name must be 80 characters or fewer.")).toBeTruthy();
    expect(screen.getByText("Description must be 400 characters or fewer.")).toBeTruthy();
    expect(calls.some((call) => call.method === "POST" && call.url.startsWith("/api/rooms"))).toBe(false);

    fireEvent.change(within(dialog).getByLabelText("Room name"), { target: { value: "  Strength block  " } });
    fireEvent.change(within(dialog).getByLabelText("Description"), { target: { value: "  Notes for the team.  " } });
    controls.hangCreate = true;
    fireEvent.click(within(dialog).getByRole("button", { name: "Create room" }));
    const creating = within(dialog).getByRole("button", { name: "Creating…" });
    expect(creating.hasAttribute("disabled")).toBe(true);
    fireEvent.click(creating);
    await waitFor(() =>
      expect(calls.filter((call) => call.method === "POST" && call.url.startsWith("/api/rooms"))).toHaveLength(1),
    );
    expect(calls.find((call) => call.method === "POST" && call.url.startsWith("/api/rooms"))?.body).toEqual({
      title: "Strength block",
      description: "Notes for the team.",
    });
    expect(calls.find((call) => call.method === "POST" && call.url.startsWith("/api/rooms"))?.body).not.toHaveProperty("ownerId");
    controls.releaseCreate();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/rooms/55555555-5555-4555-8555-555555555555"));
  });

  it("keeps the create dialog open when creation fails and does not retry", async () => {
    controls.createStatus = 500;
    renderList();
    expect(await screen.findByText("Personal training")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Create room" }));
    fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Room name"), { target: { value: "Strength" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Create room" }));
    expect(await screen.findByText("Something went wrong. Try again.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Create a private room" })).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
    const posts = calls.filter((call) => call.method === "POST" && call.url.startsWith("/api/rooms")).length;
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(calls.filter((call) => call.method === "POST" && call.url.startsWith("/api/rooms")).length).toBe(posts);
  });

  it("edits from the list with only the changed field", async () => {
    renderList();
    expect(await screen.findByText("Personal training")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Actions for Personal training" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit room" }));
    const dialog = screen.getByRole("dialog");
    const name = within(dialog).getByLabelText("Room name") as HTMLInputElement;
    expect(name.value).toBe("Personal training");
    expect(within(dialog).getByRole("button", { name: "Save changes" }).hasAttribute("disabled")).toBe(true);
    fireEvent.change(name, { target: { value: "Strength" } });
    fireEvent.change(name, { target: { value: "Personal training" } });
    expect(within(dialog).getByRole("button", { name: "Save changes" }).hasAttribute("disabled")).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Description"), { target: { value: "  Updated notes  " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Room updated.")).toBeTruthy();
    const patch = calls.find((call) => call.method === "PATCH");
    expect(patch?.body).toEqual({ description: "Updated notes" });
    expect(patch?.body).not.toHaveProperty("ownerId");
    expect(patch?.body).not.toHaveProperty("title");
  });

  it("confirms deletion, then reloads the list", async () => {
    renderList();
    expect(await screen.findByText("Personal training")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Actions for Personal training" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete room" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Personal training")).toBeTruthy();
    expect(within(dialog).getByText(/Original uploaded videos will not be deleted/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Actions for Personal training" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete room" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete room" }));
    expect(await screen.findByRole("heading", { name: "No rooms yet." })).toBeTruthy();
    expect(screen.getByText("Room deleted.")).toBeTruthy();
    expect(calls.some((call) => call.method === "DELETE")).toBe(true);
  });

  it("steps back a page after the last room on that page is deleted", async () => {
    rooms.splice(
      0,
      rooms.length,
      ...Array.from({ length: 21 }, (_, index) =>
        room({
          id: `12121212-1212-4121-8121-${String(index).padStart(12, "0")}`,
          title: index === 20 ? "Final room" : `Kept ${index}`,
        }),
      ),
    );
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Next" }));
    expect(await screen.findByText("Final room")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Actions for Final room" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete room" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete room" }));
    expect(await screen.findByText("Kept 0")).toBeTruthy();
    expect(screen.queryByText("Final room")).toBeNull();
    expect(screen.getByText("Page 1 of 1")).toBeTruthy();
  });

  it("updates the visible role after a forbidden edit", async () => {
    controls.mutationStatus = 403;
    renderList();
    expect(await screen.findByText("Personal training")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Actions for Personal training" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit room" }));
    fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Room name"), { target: { value: "Strength" } });
    rooms.splice(0, rooms.length, room({ myRole: "VIEWER", ownerId: otherUserId }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("You do not have permission to perform this action.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByText("Viewer")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Actions for Personal training" })).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it("drops the previous account when the session changes", async () => {
    renderList();
    expect(await screen.findByText("Personal training")).toBeTruthy();
    controls.user = account(otherUserId, "USER");
    rooms.splice(0, rooms.length, room({ id: "10101010-1010-4010-8010-101010101010", title: "Grace room", ownerId: otherUserId }));
    await refreshCurrentAccount();
    expect(await screen.findByText("Grace room")).toBeTruthy();
    expect(screen.queryByText("Personal training")).toBeNull();

    controls.hangList = true;
    fireEvent.change(screen.getByLabelText("Search rooms"), { target: { value: "grace" } });
    await new Promise((resolve) => setTimeout(resolve, 400));
    controls.user = account(userId, "USER");
    rooms.splice(0, rooms.length, room({ title: "Ada room" }));
    await refreshCurrentAccount();
    expect(screen.queryByText("Grace room")).toBeNull();
    const stale = controls.queue[0];
    const current = controls.queue[1];
    if (!stale || !current) throw new Error("expected the old and new list requests");
    stale(jsonResponse(200, listBody([room({ title: "Grace room" })], 1, 20, 1)));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText("Grace room")).toBeNull();
    expect(screen.queryByText("Personal training")).toBeNull();
    current(jsonResponse(200, listBody([room({ title: "Ada room" })], 1, 20, 1)));
    expect(await screen.findByText("Ada room")).toBeTruthy();
    expect(screen.queryByText("Grace room")).toBeNull();
  });

  it("removes the previous rooms after sign-out", async () => {
    renderList();
    expect(await screen.findByText("Personal training")).toBeTruthy();
    endLocalSession("session-ended");
    expect(await screen.findByText("Redirecting to sign in…")).toBeTruthy();
    expect(screen.queryByText("Personal training")).toBeNull();
  });

  it("shows a queued deletion notice for the signed-in account", async () => {
    queueRoomNotice("Room deleted.");
    renderList();
    expect(await screen.findByText("Room deleted.")).toBeTruthy();
  });
});
