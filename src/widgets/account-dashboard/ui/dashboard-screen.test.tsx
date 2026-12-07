// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatRoomTimestamp, type Room } from "@/entities/room";
import { AuthProvider, refreshCurrentAccount, resetAuthSessionForTests, updateProfile } from "@/features/auth";
import { clearRoomNotice } from "@/features/rooms";
import { getAccessToken } from "@/shared";
import { ThemeProvider, clearToasts } from "@/shared/ui";
import { DashboardScreen } from "./dashboard-screen";

const push = vi.hoisted(() => vi.fn());
const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push }),
  usePathname: () => "/dashboard",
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

const user = {
  id: userId,
  email: "ada@example.com",
  displayName: "Ada",
  globalRole: "USER",
  emailVerified: true,
  avatar: null,
};

function account(id = userId) {
  return {
    ...user,
    id,
    email: id === userId ? "ada@example.com" : "grace@example.com",
    displayName: id === userId ? "Ada" : "Grace",
  };
}

function room(overrides: Partial<Room> = {}): Room {
  return {
    id: "33333333-3333-4333-8333-333333333333",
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

describe("dashboard", () => {
  const calls: Call[] = [];
  const rooms: Room[] = [];
  const controls = {
    user: account(),
    ownedStatus: 200,
    sharedStatus: 200,
    createStatus: 201,
    hangList: false,
    refreshFailuresAfter: 0,
    queue: [] as Array<(response: Response) => void>,
  };
  let refreshCount = 0;

  beforeEach(() => {
    clearRoomNotice();
    clearToasts();
    calls.length = 0;
    rooms.splice(0, rooms.length, room(), sharedRoom());
    controls.user = account();
    controls.ownedStatus = 200;
    controls.sharedStatus = 200;
    controls.createStatus = 201;
    controls.hangList = false;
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
    clearRoomNotice();
    clearToasts();
    resetAuthSessionForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function sharedRoom(): Room {
    return room({
      id: "44444444-4444-4444-8444-444444444444",
      title: "Shared training",
      description: "Notes from the coach.",
      ownerId: otherUserId,
      myRole: "VIEWER",
    });
  }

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
    if (url.pathname === "/api/users/me" && method === "PATCH") {
      return jsonResponse(200, { ...controls.user, displayName: body && typeof body === "object" ? (body as { displayName?: string }).displayName : "Ada" });
    }
    if (url.pathname === "/api/rooms" && method === "GET") return handleList(url);
    if (url.pathname === "/api/rooms" && method === "POST") return handleCreate(body);
    return jsonResponse(500, { message: "secret stack" });
  }

  function handleList(url: URL): Promise<Response> | Response {
    if (controls.hangList) {
      return new Promise<Response>((resolve) => {
        controls.queue.push(resolve);
      });
    }
    const scope = url.searchParams.get("scope") ?? "all";
    const status = scope === "shared" ? controls.sharedStatus : controls.ownedStatus;
    const page = Number(url.searchParams.get("page") ?? "1");
    const limit = Number(url.searchParams.get("limit") ?? "20");
    if (status !== 200) {
      return jsonResponse(status, { message: "Room could not be read", stack: "secret stack" });
    }
    const filtered = rooms.filter((item) => {
      if (scope === "owned") return item.myRole === "OWNER";
      if (scope === "shared") return item.myRole !== "OWNER";
      return true;
    });
    const start = (page - 1) * limit;
    return jsonResponse(200, listBody(filtered.slice(start, start + limit), page, limit, filtered.length));
  }

  function handleCreate(body: unknown): Response {
    if (controls.createStatus !== 201) {
      return jsonResponse(controls.createStatus, { message: "title is invalid", stack: "secret" });
    }
    const record = body && typeof body === "object" ? (body as { title?: string; description?: string }) : {};
    const created = room({
      id: "55555555-5555-4555-8555-555555555555",
      title: record.title ?? "",
      description: record.description ?? "",
      myRole: "OWNER",
      ownerId: controls.user.id,
    });
    rooms.unshift(created);
    return jsonResponse(201, created);
  }

  function renderDashboard() {
    return render(
      <ThemeProvider>
        <AuthProvider>
          <DashboardScreen />
        </AuthProvider>
      </ThemeProvider>,
    );
  }

  function roomGets(scope: string): Call[] {
    return calls.filter((call) => call.method === "GET" && call.url.includes(`/api/rooms?`) && call.url.includes(`scope=${scope}`));
  }

  it("shows a loading state and does not redirect while the session is starting", async () => {
    let release: (response: Response) => void = () => {};
    let fetches = 0;
    vi.stubGlobal("fetch", () => {
      fetches += 1;
      return new Promise<Response>((resolve) => {
        release = resolve;
      });
    });
    renderDashboard();

    expect(screen.getByRole("status").textContent).toContain("Loading your session");
    expect(screen.queryByText("Welcome back, Ada")).toBeNull();
    expect(screen.queryByText("Loading your rooms…")).toBeNull();
    expect(replace).not.toHaveBeenCalled();
    expect(fetches).toBe(1);

    release(jsonResponse(401, { message: "Unauthorized", accessToken: "memory-access-token" }));
    await screen.findByText("Redirecting to sign in…");
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/login");
    });
    expect(document.body.textContent).not.toContain("memory-access-token");
    expect(fetches).toBe(1);
  });

  it("welcomes the signed-in person by name and leaves email off the page", async () => {
    renderDashboard();

    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeTruthy();
    expect(screen.getByText("Welcome back, Ada")).toBeTruthy();
    expect(screen.queryByText("ada@example.com")).toBeNull();
    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.queryByRole("button", { name: "Log out" })).toBeNull();
    expect(screen.queryByText("Administration")).toBeNull();
    expect(screen.queryByRole("link", { name: "Users" })).toBeNull();
    expect(screen.getByRole("link", { name: "Manage profile" }).getAttribute("href")).toBe("/profile");
    expect(screen.getByRole("link", { name: "Browse rooms" }).getAttribute("href")).toBe("/rooms");
    expect(screen.getByRole("link", { name: "View all rooms" }).getAttribute("href")).toBe("/rooms");
    expect(document.body.textContent).not.toContain("memory-access-token");
    expect(localStorage.getItem("accessToken")).toBeNull();
    expect(getAccessToken()).toBe("memory-access-token");
  });

  it("shows a renamed account without another refresh", async () => {
    renderDashboard();
    expect(await screen.findByText("Welcome back, Ada")).toBeTruthy();
    const refreshes = refreshCount;
    await updateProfile("Ada Lovelace");

    expect(await screen.findByText("Welcome back, Ada Lovelace")).toBeTruthy();
    expect(screen.queryByText("ada@example.com")).toBeNull();
    expect(refreshCount).toBe(refreshes);
  });

  it("shows owned and shared rooms from the API and no invented stats", async () => {
    const longTitle = "A".repeat(80);
    rooms.splice(
      0,
      rooms.length,
      room({ id: "12121212-1212-4121-8121-000000000001", title: longTitle, description: "" }),
      room({ id: "12121212-1212-4121-8121-000000000002", title: "Owned two" }),
      room({ id: "12121212-1212-4121-8121-000000000003", title: "Owned three", description: "" }),
      room({ id: "12121212-1212-4121-8121-000000000004", title: "Owned four" }),
      room({ id: "12121212-1212-4121-8121-000000000005", title: "Owned five" }),
      sharedRoom(),
      room({
        id: "12121212-1212-4121-8121-000000000006",
        title: "Editing room",
        description: "Shared draft.",
        ownerId: otherUserId,
        myRole: "EDITOR",
      }),
    );

    renderDashboard();

    expect(await screen.findByRole("link", { name: longTitle })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Owned four" })).toBeTruthy();
    expect(screen.queryByText("Owned five")).toBeNull();
    expect(screen.getByRole("link", { name: "Shared training" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Editing room" })).toBeTruthy();
    expect(screen.getByText("Viewer")).toBeTruthy();
    expect(screen.getByText("Editor")).toBeTruthy();
    expect(screen.getAllByText("Owner").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Private room").length).toBeGreaterThan(0);
    expect(screen.getByText("Notes from the coach.")).toBeTruthy();
    expect(screen.getByText("Shared draft.")).toBeTruthy();
    expect(screen.getAllByText(`Updated ${formatRoomTimestamp("2026-12-04T12:30:00.000Z")}`).length).toBeGreaterThan(0);

    const longLink = screen.getByRole("link", { name: longTitle });
    expect(longLink.getAttribute("href")).toBe("/rooms/12121212-1212-4121-8121-000000000001");
    expect(longLink.className).toContain("line-clamp-2");
    expect(longLink.className).toContain("break-words");
    const blankCard = longLink.closest("article");
    expect(blankCard?.textContent).not.toContain("No description");
    expect(blankCard?.querySelectorAll("p")).toHaveLength(1);

    expect(screen.getByRole("link", { name: "Shared training" }).getAttribute("href")).toBe(
      "/rooms/44444444-4444-4444-8444-444444444444",
    );
    fireEvent.click(screen.getByRole("link", { name: "Shared training" }).closest("article") as HTMLElement);
    expect(push).toHaveBeenCalledWith("/rooms/44444444-4444-4444-8444-444444444444");

    const ownedList = screen.getByRole("list", { name: "My Rooms" });
    expect(ownedList.className).toContain("grid-cols-1");
    expect(ownedList.className).toContain("@min-[80rem]:grid-cols-4");
    expect(screen.getByRole("heading", { name: "Dashboard" }).closest("section")?.className).not.toContain("max-w-3xl");

    expect(roomGets("owned").some((call) => call.url.includes("limit=4") && call.url.includes("page=1"))).toBe(true);
    expect(roomGets("shared").some((call) => call.url.includes("limit=4") && call.url.includes("page=1"))).toBe(true);
    expect(screen.getAllByRole("link", { name: "View all" }).every((link) => link.getAttribute("href") === "/rooms")).toBe(true);

    const text = document.body.textContent ?? "";
    expect(text).not.toContain("Demo room");
    expect(text).not.toContain("Watch time");
    expect(text).not.toContain("subscribers");
    expect(text).not.toMatch(/\d+ views/);
    expect(calls.some((call) => call.url.includes("/api/stats") || call.url.includes("/api/dashboard"))).toBe(false);
    expect(text).not.toContain("ada@example.com");
  });

  it("makes the first room the focus when the account has no rooms", async () => {
    rooms.splice(0, rooms.length);
    renderDashboard();

    expect(await screen.findByRole("heading", { name: "No rooms yet." })).toBeTruthy();
    expect(screen.getByText("Create your first room to start organizing and sharing videos.")).toBeTruthy();
    expect(screen.getByText("No shared rooms yet.")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "No shared rooms yet." })).toBeNull();
    expect(screen.queryByText("Rooms you are invited to will appear here.")).toBeNull();
    expect(screen.queryByText("Personal training")).toBeNull();
    expect(screen.queryByText("Demo room")).toBeNull();
    const panel = screen.getByRole("heading", { name: "No rooms yet." }).parentElement;
    expect(panel).toBeTruthy();
    fireEvent.click(within(panel as HTMLElement).getByRole("button", { name: "Create room" }));
    expect(screen.getByRole("heading", { name: "Create a private room" })).toBeTruthy();
  });

  it("keeps a compact shared empty state when the account still owns rooms", async () => {
    rooms.splice(0, rooms.length, room());
    renderDashboard();

    expect(await screen.findByRole("link", { name: "Personal training" })).toBeTruthy();
    expect(screen.getByText("No shared rooms yet.")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "No rooms yet." })).toBeNull();
    expect(screen.queryByText("Rooms you are invited to will appear here.")).toBeNull();
    const shared = screen.getByRole("region", { name: "Shared with me" });
    expect(within(shared).queryByRole("link", { name: "View all" })).toBeNull();
  });

  it("shows the owned empty state without hiding shared rooms", async () => {
    rooms.splice(0, rooms.length, sharedRoom());
    renderDashboard();

    expect(await screen.findByRole("link", { name: "Shared training" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "No rooms yet." })).toBeTruthy();
    expect(screen.getByText("Viewer")).toBeTruthy();
    expect(screen.queryByText("No shared rooms yet.")).toBeNull();
  });

  it("keeps shared rooms visible when owned rooms fail, then retries only that list", async () => {
    controls.ownedStatus = 500;
    renderDashboard();

    expect(await screen.findByRole("link", { name: "Shared training" })).toBeTruthy();
    const owned = screen.getByRole("region", { name: "My Rooms" });
    expect(within(owned).getByText("Rooms could not be loaded")).toBeTruthy();
    expect(within(owned).getByText("Something went wrong. Try again.")).toBeTruthy();
    expect(within(owned).queryByText("Personal training")).toBeNull();
    expect(document.body.textContent).not.toContain("secret stack");

    const sharedBefore = roomGets("shared").length;
    const ownedBefore = roomGets("owned").length;
    controls.ownedStatus = 200;
    fireEvent.click(within(owned).getByRole("button", { name: "Retry" }));

    expect(await within(owned).findByRole("link", { name: "Personal training" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Shared training" })).toBeTruthy();
    expect(roomGets("owned")).toHaveLength(ownedBefore + 1);
    expect(roomGets("shared")).toHaveLength(sharedBefore);
  });

  it("keeps owned rooms visible when shared rooms fail", async () => {
    controls.sharedStatus = 500;
    renderDashboard();

    expect(await screen.findByRole("link", { name: "Personal training" })).toBeTruthy();
    const shared = screen.getByRole("region", { name: "Shared with me" });
    expect(within(shared).getByText("Shared rooms could not be loaded")).toBeTruthy();
    expect(within(shared).queryByText("No shared rooms yet.")).toBeNull();
    expect(screen.queryByText("Personal training")).toBeTruthy();

    controls.sharedStatus = 200;
    fireEvent.click(within(shared).getByRole("button", { name: "Retry" }));
    expect(await within(shared).findByRole("link", { name: "Shared training" })).toBeTruthy();
    expect(screen.getByText("Viewer")).toBeTruthy();
  });

  it("shows room skeletons until each list returns", async () => {
    controls.hangList = true;
    renderDashboard();

    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeTruthy();
    expect(screen.getByRole("status", { name: "Loading your rooms…" })).toBeTruthy();
    expect(screen.getByRole("status", { name: "Loading shared rooms…" })).toBeTruthy();
    expect(screen.queryByText("Personal training")).toBeNull();

    const pending = controls.queue.splice(0, controls.queue.length);
    expect(pending).toHaveLength(2);
    for (const resolve of pending) {
      resolve(jsonResponse(200, listBody([], 1, 4, 0)));
    }
    expect(await screen.findByRole("heading", { name: "No rooms yet." })).toBeTruthy();
  });

  it("creates a room from the primary button and opens it", async () => {
    renderDashboard();
    expect(await screen.findByRole("link", { name: "Personal training" })).toBeTruthy();
    const before = roomGets("owned").length;

    fireEvent.click(screen.getByRole("button", { name: "Create room" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Create room" }));
    expect(screen.getByText("Enter a room name.")).toBeTruthy();
    expect(calls.some((call) => call.method === "POST" && call.url.startsWith("/api/rooms"))).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(roomGets("owned")).toHaveLength(before);

    fireEvent.change(within(dialog).getByLabelText("Room name"), { target: { value: "  Strength block  " } });
    fireEvent.change(within(dialog).getByLabelText("Description"), { target: { value: "  Notes for the team.  " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create room" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/rooms/55555555-5555-4555-8555-555555555555"));
    expect(calls.find((call) => call.method === "POST" && call.url.startsWith("/api/rooms"))?.body).toEqual({
      title: "Strength block",
      description: "Notes for the team.",
    });
  });

  it("opens the same create dialog from quick actions", async () => {
    renderDashboard();
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Create a room" }));
    expect(screen.getByRole("heading", { name: "Create a private room" })).toBeTruthy();
  });

  it("opens login when a room list cannot refresh the session", async () => {
    controls.ownedStatus = 401;
    controls.refreshFailuresAfter = 1;
    renderDashboard();

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("Personal training")).toBeNull();
  });

  it("replaces the previous account's rooms", async () => {
    renderDashboard();
    expect(await screen.findByRole("link", { name: "Personal training" })).toBeTruthy();

    controls.user = account(otherUserId);
    rooms.splice(
      0,
      rooms.length,
      room({
        id: "10101010-1010-4010-8010-101010101010",
        title: "Grace room",
        ownerId: otherUserId,
        myRole: "OWNER",
      }),
    );
    await refreshCurrentAccount();

    expect(await screen.findByRole("link", { name: "Grace room" })).toBeTruthy();
    expect(screen.queryByText("Personal training")).toBeNull();
    expect(screen.queryByText("Shared training")).toBeNull();
    expect(screen.getByText("Welcome back, Grace")).toBeTruthy();
  });
});
