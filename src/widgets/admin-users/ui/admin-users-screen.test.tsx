// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminUser, GlobalRoleName } from "@/entities/user";
import { AuthProvider, resetAuthSessionForTests } from "@/features/auth";
import { getAccessToken } from "@/shared";
import { ThemeProvider, Toaster, clearToasts } from "@/shared/ui";
import { AdminShell } from "./admin-shell";
import { AdminUsersScreen } from "./admin-users-screen";

const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => "/admin/users",
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: React.ReactNode }) => <a href={href}>{children}</a>,
}));

const actorId = "6d5f6c1a-1c2b-4d3e-8f90-123456789abc";
const memberId = "11111111-1111-4111-8111-111111111111";

function adminUser(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: memberId,
    email: "grace@example.com",
    displayName: "Grace Hopper",
    globalRole: "USER",
    emailVerified: true,
    disabledAt: null,
    createdAt: "2026-12-03T10:00:00.000Z",
    updatedAt: "2026-12-03T10:00:00.000Z",
    ...overrides,
  };
}

function actorUser(role: GlobalRoleName = "SUPER_ADMIN"): AdminUser {
  return adminUser({
    id: actorId,
    email: "ada@example.com",
    displayName: "Ada Admin",
    globalRole: role,
    createdAt: "2026-12-01T10:00:00.000Z",
  });
}

interface Call {
  url: string;
  method: string;
  body: unknown;
  authorization: string | null;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function listBody(items: AdminUser[], page: number, limit: number, total = items.length) {
  return {
    items: items.map((item) => ({ ...item, passwordHash: "secret-hash" })),
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

describe("user management", () => {
  const calls: Call[] = [];
  const users: AdminUser[] = [];
  const controls = {
    role: "SUPER_ADMIN" as GlobalRoleName,
    listStatus: 200,
    statsStatus: 200,
    detailStatus: 200,
    mutationStatus: 200,
    mutationCode: null as string | null,
    totals: { all: 4, active: 3, disabled: 1 },
    hangSearch: null as string | null,
    releaseSearch: (() => undefined) as (body?: unknown) => void,
    hangMutation: false,
    releaseMutation: (() => undefined) as (value?: unknown) => void,
    holdMeFrom: 0,
    releaseMe: (() => undefined) as (role?: GlobalRoleName) => void,
  };

  beforeEach(() => {
    calls.length = 0;
    users.splice(0, users.length, actorUser(), adminUser());
    controls.role = "SUPER_ADMIN";
    controls.listStatus = 200;
    controls.statsStatus = 200;
    controls.detailStatus = 200;
    controls.mutationStatus = 200;
    controls.mutationCode = null;
    controls.totals = { all: 4, active: 3, disabled: 1 };
    controls.hangSearch = null;
    controls.hangMutation = false;
    controls.holdMeFrom = 0;
    replace.mockReset();
    resetAuthSessionForTests();
    clearToasts();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => new AbortController().signal);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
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
    calls.push({
      url: url.toString(),
      method,
      body,
      authorization: new Headers(init?.headers).get("Authorization"),
    });
    if (url.pathname === "/api/auth/refresh") {
      return jsonResponse(200, { accessToken: "memory-access-token", tokenType: "Bearer", expiresIn: 900 });
    }
    if (url.pathname === "/api/auth/me") {
      const meCalls = calls.filter((call) => call.url.includes("/api/auth/me")).length;
      if (controls.holdMeFrom > 0 && meCalls >= controls.holdMeFrom) {
        return new Promise<Response>((resolve) => {
          controls.releaseMe = (role) => resolve(jsonResponse(200, { ...actorUser(role), passwordHash: "secret-hash" }));
        });
      }
      return jsonResponse(200, { ...actorUser(controls.role), passwordHash: "secret-hash" });
    }
    if (url.pathname === "/api/admin/users") return handleList(url);
    const roleMatch = url.pathname.match(/^\/api\/admin\/users\/([^/]+)\/role$/);
    const statusMatch = url.pathname.match(/^\/api\/admin\/users\/([^/]+)\/status$/);
    const detailMatch = url.pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (roleMatch && method === "PATCH") return handleMutation(roleMatch[1] ?? "", body, "role");
    if (statusMatch && method === "PATCH") return handleMutation(statusMatch[1] ?? "", body, "status");
    if (detailMatch && method === "GET") {
      if (controls.detailStatus !== 200) {
        return jsonResponse(controls.detailStatus, { message: "PrismaClientKnownRequestError", stack: "secret" });
      }
      const id = decodeURIComponent(detailMatch[1] ?? "");
      const found = users.find((user) => user.id === id) ?? users[0];
      return jsonResponse(200, { ...found, passwordHash: "secret-hash", tokenHash: "token-hash" });
    }
    return jsonResponse(500, { message: "PrismaClientKnownRequestError" });
  }

  function handleList(url: URL): Promise<Response> | Response {
    const params = url.searchParams;
    const limit = Number(params.get("limit") ?? "20");
    const page = Number(params.get("page") ?? "1");
    const search = params.get("search");
    const isStats = limit === 1 && !search && !params.get("role") && !params.get("emailVerified");
    if (isStats) {
      if (controls.statsStatus !== 200) {
        return jsonResponse(controls.statsStatus, { message: "PrismaClientKnownRequestError" });
      }
      const status = params.get("status");
      const total = status === "active" ? controls.totals.active : status === "disabled" ? controls.totals.disabled : controls.totals.all;
      return jsonResponse(200, listBody([], 1, 1, total));
    }
    if (controls.listStatus !== 200) {
      return jsonResponse(controls.listStatus, { message: "PrismaClientKnownRequestError", stack: "secret stack" });
    }
    if (controls.hangSearch && search === controls.hangSearch) {
      return new Promise<Response>((resolve) => {
        controls.releaseSearch = (next) => resolve(jsonResponse(200, next));
      });
    }
    const filtered = users.filter((user) => {
      if (search && !`${user.email} ${user.displayName}`.toLowerCase().includes(search.toLowerCase())) return false;
      if (params.get("role") && user.globalRole !== params.get("role")) return false;
      if (params.get("status") === "active" && user.disabledAt !== null) return false;
      if (params.get("status") === "disabled" && user.disabledAt === null) return false;
      if (params.get("emailVerified") === "true" && !user.emailVerified) return false;
      if (params.get("emailVerified") === "false" && user.emailVerified) return false;
      return true;
    });
    const start = (page - 1) * limit;
    return jsonResponse(200, listBody(filtered.slice(start, start + limit), page, limit, filtered.length));
  }

  function handleMutation(rawId: string, body: unknown, action: "role" | "status"): Promise<Response> | Response {
    if (controls.hangMutation) {
      return new Promise<Response>((resolve) => {
        controls.releaseMutation = () => resolve(finishMutation(rawId, body, action));
      });
    }
    return finishMutation(rawId, body, action);
  }

  function finishMutation(rawId: string, body: unknown, action: "role" | "status"): Response {
    if (controls.mutationStatus !== 200) {
      return jsonResponse(controls.mutationStatus, {
        message: "PrismaClientKnownRequestError",
        code: controls.mutationCode,
        stack: "PrismaClientKnownRequestError",
      });
    }
    const id = decodeURIComponent(rawId);
    const current = users.find((user) => user.id === id);
    if (!current) return jsonResponse(404, { message: "User was not found" });
    if (action === "role" && body && typeof body === "object" && "globalRole" in body) {
      current.globalRole = (body as { globalRole: GlobalRoleName }).globalRole;
    }
    if (action === "status" && body && typeof body === "object" && "disabled" in body) {
      current.disabledAt = (body as { disabled: boolean }).disabled ? "2026-12-04T10:00:00.000Z" : null;
    }
    return jsonResponse(200, { ...current, passwordHash: "secret-hash" });
  }

  function renderScreen() {
    return render(
      <ThemeProvider>
        <Toaster />
        <AuthProvider>
          <AdminShell>
            <AdminUsersScreen />
          </AdminShell>
        </AuthProvider>
      </ThemeProvider>,
    );
  }

  async function openScreen() {
    renderScreen();
    expect(await screen.findByRole("heading", { name: "User management" })).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText("Loading users…")).toBeNull();
    });
  }

  function adminGets(): Call[] {
    return calls.filter((call) => call.method === "GET" && call.url.includes("/api/admin/users"));
  }

  async function choose(label: string, option: string) {
    const trigger = screen.getByRole("combobox", { name: label });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" });
    fireEvent.click(await screen.findByRole("option", { name: option }));
  }

  it("loads the server page and global counts that are not taken from that page", async () => {
    await openScreen();
    expect(await screen.findByText("Grace Hopper")).toBeTruthy();
    expect(screen.getByText("You")).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByRole("article", { name: "Total users" }).textContent).toContain("4");
    });
    expect(screen.getByRole("article", { name: "Active users" }).textContent).toContain("3");
    expect(screen.getByRole("article", { name: "Disabled users" }).textContent).toContain("1");
    expect(screen.getByText("Showing 1–2 of 2")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Previous" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Rows per page" })).toBeNull();
    expect(document.body.textContent).not.toContain("secret-hash");
    expect(document.body.textContent).not.toContain("Page 1 of 0");
    expect(document.body.textContent).not.toContain("Page 1 of 1");
    const stats = calls.filter((call) => call.url.includes("limit=1"));
    expect(stats.some((call) => call.url.includes("status=active"))).toBe(true);
    expect(stats.some((call) => call.url.includes("status=disabled"))).toBe(true);
    expect(stats.every((call) => !call.url.includes("search="))).toBe(true);
    expect(localStorage.getItem("accessToken")).toBeNull();
    expect(getAccessToken()).toBe("memory-access-token");
  });

  it("shows an empty directory without a zero page", async () => {
    users.splice(0, users.length);
    controls.totals = { all: 0, active: 0, disabled: 0 };
    await openScreen();
    expect(screen.getByRole("heading", { name: "No users yet" })).toBeTruthy();
    expect(screen.queryByText("Page 1 of 0")).toBeNull();
    expect(screen.getByRole("article", { name: "Total users" }).textContent).toContain("0");
  });

  it("shows a load error and retries without the server payload", async () => {
    controls.listStatus = 500;
    await openScreen();
    expect(await screen.findByRole("heading", { name: "Users could not be loaded" })).toBeTruthy();
    expect(document.body.textContent).not.toContain("Prisma");
    controls.listStatus = 200;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Grace Hopper")).toBeTruthy();
  });

  it("keeps counters unavailable instead of showing zero when the count request fails", async () => {
    controls.statsStatus = 500;
    await openScreen();
    await waitFor(() => {
      expect(screen.getByRole("article", { name: "Total users" }).textContent).toContain("Unavailable");
    });
    expect(screen.getByRole("article", { name: "Total users" }).textContent).not.toContain("0");
    expect(screen.getByText("Grace Hopper")).toBeTruthy();
  });

  it("debounces a trimmed search, resets the page, and ignores an older response", async () => {
    users.splice(0, users.length, ...Array.from({ length: 25 }, (_, index) => adminUser({
      id: `11111111-1111-4111-8111-${String(index).padStart(12, "0")}`,
      email: `person${index}@example.com`,
      displayName: `Person ${index}`,
    })));
    await openScreen();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(calls.some((call) => call.url.includes("page=2"))).toBe(true));

    controls.hangSearch = "one";
    fireEvent.change(screen.getByLabelText("Search users"), { target: { value: "  one  " } });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(calls.some((call) => call.url.includes("search=one"))).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(calls.some((call) => call.url.includes("search=one") && call.url.includes("page=1"))).toBe(true);

    controls.hangSearch = null;
    fireEvent.change(screen.getByLabelText("Search users"), { target: { value: "person1" } });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(await screen.findByText("person1@example.com")).toBeTruthy();
    controls.releaseSearch(listBody([adminUser({ displayName: "Stale Person", email: "stale@example.com" })], 1, 20));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText("Stale Person")).toBeNull();
  });

  it("sends role, status, and emailVerified false to the backend and can reset them", async () => {
    users.push(adminUser({
      id: "22222222-2222-4222-8222-222222222222",
      email: "mod@example.com",
      displayName: "Mod Person",
      globalRole: "MODERATOR",
      emailVerified: false,
      disabledAt: "2026-12-04T10:00:00.000Z",
    }));
    await openScreen();
    await choose("Role", "Moderator");
    await waitFor(() => expect(calls.some((call) => call.url.includes("role=MODERATOR") && call.url.includes("page=1"))).toBe(true));
    expect(await screen.findByText("Mod Person")).toBeTruthy();
    expect(screen.queryByText("Grace Hopper")).toBeNull();

    await choose("Status", "Disabled");
    await choose("Email verification", "Email not verified");
    await waitFor(() =>
      expect(
        calls.some((call) => call.url.includes("status=disabled") && call.url.includes("emailVerified=false")),
      ).toBe(true),
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Reset filters" })[0]!);
    await waitFor(() => expect(calls.at(-1)?.url.includes("role=")).toBe(false));
    expect(screen.getByLabelText("Search users")).toBeTruthy();
  });

  it("pages on the server and changes the page size", async () => {
    users.splice(0, users.length, ...Array.from({ length: 25 }, (_, index) => adminUser({
      id: `11111111-1111-4111-8111-${String(index).padStart(12, "0")}`,
      email: `person${index}@example.com`,
      displayName: `Person ${index}`,
    })));
    await openScreen();
    expect((screen.getByRole("button", { name: "Previous" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Page 2 of 2")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "50", pressed: false }));
    await waitFor(() => expect(calls.some((call) => call.url.includes("limit=50") && call.url.includes("page=1"))).toBe(true));
    expect(await screen.findByRole("group", { name: "Rows per page" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
  });

  it("shows user details from the server and copies the id", async () => {
    await openScreen();
    fireEvent.click(screen.getByRole("button", { name: "Actions for Grace Hopper" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "View details" }));
    expect(await screen.findByText("Loading user…")).toBeTruthy();
    expect(await screen.findByText(memberId)).toBeTruthy();
    expect(screen.getAllByText("Grace Hopper").length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain("secret-hash");
    expect(document.body.textContent).not.toContain("token-hash");
    fireEvent.click(screen.getByRole("button", { name: "Copy user ID" }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(memberId));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
  });

  it("changes a role with the request body and refreshes the table", async () => {
    await openScreen();
    fireEvent.click(screen.getByRole("button", { name: "Actions for Grace Hopper" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Change role" }));
    expect(screen.getByText(/Current role:/).textContent).toContain("User");
    expect((screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: /Moderator/ }));
    expect((screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement).disabled).toBe(false);
    const before = calls.filter((call) => call.url.includes("/role")).length;
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Role updated.")).toBeTruthy();
    const patches = calls.filter((call) => call.url.includes("/role"));
    expect(patches).toHaveLength(before + 1);
    expect(patches.at(-1)?.body).toEqual({ globalRole: "MODERATOR" });
    expect(patches.at(-1)?.method).toBe("PATCH");
    expect(await screen.findByText("Moderator")).toBeTruthy();
  });

  it("keeps the row and the dialog when the last super administrator cannot be removed", async () => {
    await openScreen();
    controls.mutationStatus = 409;
    controls.mutationCode = "LAST_ACTIVE_SUPER_ADMIN";
    fireEvent.click(screen.getByRole("button", { name: "Actions for Ada Admin" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Change role" }));
    fireEvent.click(screen.getByRole("radio", { name: /^User/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("At least one active super administrator must remain.");
    expect(screen.getByRole("heading", { name: "Change role" })).toBeTruthy();
    expect(screen.getAllByText("Super Admin").length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain("Prisma");
    expect(getAccessToken()).toBe("memory-access-token");
  });

  it("shows the eligibility error without changing the row", async () => {
    await openScreen();
    controls.mutationStatus = 409;
    controls.mutationCode = "SUPER_ADMIN_TARGET_NOT_ELIGIBLE";
    fireEvent.click(screen.getByRole("button", { name: "Actions for Grace Hopper" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Change role" }));
    fireEvent.click(screen.getByRole("radio", { name: /Super Admin/ }));
    expect(screen.getByText("This role grants full access to platform user management.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain(
      "Only an enabled user with a verified email can become a super administrator.",
    );
    expect(screen.getByRole("heading", { name: "Change role" })).toBeTruthy();
  });

  it("refreshes the signed-in profile and closes administration when the current role is removed", async () => {
    controls.holdMeFrom = 3;
    await openScreen();
    fireEvent.click(screen.getByRole("button", { name: "Actions for Ada Admin" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Change role" }));
    expect(screen.getByText(/changing your own role/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /^User/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Role updated.")).toBeTruthy();
    const meBeforeRelease = calls.filter((call) => call.url.includes("/api/auth/me")).length;
    controls.releaseMe("USER");
    expect(await screen.findByRole("heading", { name: "Access denied" })).toBeTruthy();
    expect(screen.queryByText("Administration")).toBeNull();
    expect(screen.queryByText("Grace Hopper")).toBeNull();
    expect(calls.filter((call) => call.url.includes("/api/auth/me")).length).toBe(meBeforeRelease);
    expect(replace).not.toHaveBeenCalledWith("/login");
    expect(getAccessToken()).toBe("memory-access-token");
  });

  it("disables an account after confirmation and refreshes the counts", async () => {
    await openScreen();
    const statsBefore = calls.filter((call) => call.url.includes("limit=1")).length;
    fireEvent.click(screen.getByRole("button", { name: "Actions for Grace Hopper" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Disable account" }));
    expect(screen.getByRole("heading", { name: "Disable user account?" })).toBeTruthy();
    expect(screen.getByText(/all existing sessions will be revoked/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(calls.filter((call) => call.url.includes("/status"))).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Actions for Grace Hopper" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Disable account" }));
    fireEvent.click(screen.getByRole("button", { name: "Disable account" }));
    expect(await screen.findByText("Account disabled.")).toBeTruthy();
    const patches = calls.filter((call) => call.url.includes("/status"));
    expect(patches).toEqual([
      expect.objectContaining({ method: "PATCH", body: { disabled: true } }),
    ]);
    await waitFor(() => expect(calls.filter((call) => call.url.includes("limit=1")).length).toBeGreaterThan(statsBefore));
    expect(screen.getByText("Disabled")).toBeTruthy();
  });

  it("does not send a second status change while the first is loading", async () => {
    await openScreen();
    controls.hangMutation = true;
    fireEvent.click(screen.getByRole("button", { name: "Actions for Grace Hopper" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Disable account" }));
    fireEvent.click(screen.getByRole("button", { name: "Disable account" }));
    expect(await screen.findByRole("button", { name: "Disabling…" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Disabling…" }));
    expect(calls.filter((call) => call.url.includes("/status"))).toHaveLength(1);
    controls.releaseMutation(null);
    expect(await screen.findByText("Account disabled.")).toBeTruthy();
    expect(calls.filter((call) => call.url.includes("/status"))).toHaveLength(1);
  });

  it("keeps the dialog open when disabling the last super administrator is rejected", async () => {
    await openScreen();
    controls.mutationStatus = 409;
    controls.mutationCode = "LAST_ACTIVE_SUPER_ADMIN";
    fireEvent.click(screen.getByRole("button", { name: "Actions for Ada Admin" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Disable account" }));
    expect(screen.getByText(/disabling your own account/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Disable account" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Disable user account?" })).toBeTruthy();
    expect(getAccessToken()).toBe("memory-access-token");
    expect(replace).not.toHaveBeenCalled();
  });

  it("enables a disabled account", async () => {
    users[1] = adminUser({ disabledAt: "2026-12-04T08:00:00.000Z" });
    await openScreen();
    fireEvent.click(screen.getByRole("button", { name: "Actions for Grace Hopper" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Enable account" }));
    expect(screen.getByText(/Previously revoked sessions will not be restored/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Enable account" }));
    expect(await screen.findByText("Account enabled.")).toBeTruthy();
    expect(calls.filter((call) => call.url.includes("/status")).at(-1)?.body).toEqual({ disabled: false });
  });

  it("ends the local session after the current account is disabled and does not retry", async () => {
    await openScreen();
    const gets = adminGets().length;
    fireEvent.click(screen.getByRole("button", { name: "Actions for Ada Admin" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Disable account" }));
    fireEvent.click(screen.getByRole("button", { name: "Disable account" }));
    await screen.findByText("Redirecting to sign in…");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(getAccessToken()).toBeNull();
    expect(adminGets()).toHaveLength(gets);
    expect(calls.filter((call) => call.url.includes("/api/auth/refresh")).length).toBe(1);
  });

  it("drops administration after an admin request returns 403", async () => {
    await openScreen();
    controls.listStatus = 403;
    controls.role = "USER";
    const meBefore = calls.filter((call) => call.url.includes("/api/auth/me")).length;
    await choose("Role", "User");
    expect(await screen.findByRole("heading", { name: "Access denied" })).toBeTruthy();
    expect(screen.queryByText("Grace Hopper")).toBeNull();
    expect(screen.queryByText("Administration")).toBeNull();
    const meAfter = calls.filter((call) => call.url.includes("/api/auth/me")).length;
    expect(meAfter).toBe(meBefore + 1);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(calls.filter((call) => call.url.includes("/api/auth/me")).length).toBe(meAfter);
    expect(getAccessToken()).toBe("memory-access-token");
    expect(replace).not.toHaveBeenCalledWith("/login");
  });
});
