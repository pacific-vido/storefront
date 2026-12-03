import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken, setAccessToken } from "@/shared";
import { adminUserPath, buildAdminUsersPath, getAdminUser, listAdminUsers, updateAdminUserRole, updateAdminUserStatus } from "./admin-users-api";

const user = {
  id: "6d5f6c1a-1c2b-4d3e-8f90-123456789abc",
  email: "ada@example.com",
  displayName: "Ada",
  globalRole: "USER",
  emailVerified: false,
  disabledAt: null,
  createdAt: "2026-12-03T10:00:00.000Z",
  updatedAt: "2026-12-03T10:00:00.000Z",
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

describe("admin user paths", () => {
  it("serializes filters, including emailVerified false, without a second /api prefix", () => {
    const path = buildAdminUsersPath({
      page: 1,
      limit: 20,
      search: "  ada  ",
      role: "MODERATOR",
      status: "disabled",
      emailVerified: false,
    });
    const url = new URL(path, "http://localhost:3000");
    expect(url.pathname).toBe("/api/admin/users");
    expect(url.searchParams.get("search")).toBe("ada");
    expect(url.searchParams.get("role")).toBe("MODERATOR");
    expect(url.searchParams.get("status")).toBe("disabled");
    expect(url.searchParams.get("emailVerified")).toBe("false");
    expect(path.startsWith("/api/api")).toBe(false);
    expect(adminUserPath(user.id, "role")).toBe(`/api/admin/users/${user.id}/role`);
  });

  it("omits an empty search", () => {
    expect(buildAdminUsersPath({ search: "   ", page: 1 })).toBe("/api/admin/users?page=1");
  });
});

describe("admin user requests", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    setAccessToken("memory-access-token");
  });

  afterEach(() => {
    setAccessToken(null);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("lists and updates through the bearer client without storing the token", async () => {
    const storage = { setItem: vi.fn(), getItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(), key: vi.fn(), length: 0 };
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("sessionStorage", storage);
    const calls: Array<{ url: string; method: string; body: unknown; authorization: string | null }> = [];
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlOf(input);
      calls.push({
        url,
        method: init?.method ?? "GET",
        body: init?.body ? JSON.parse(String(init.body)) : null,
        authorization: new Headers(init?.headers).get("Authorization"),
      });
      if (url.includes("/role")) return jsonResponse(200, { ...user, globalRole: "MODERATOR" });
      if (url.includes("/status")) return jsonResponse(200, { ...user, disabledAt: "2026-12-04T10:00:00.000Z" });
      if (url.endsWith(`/api/admin/users/${user.id}`)) return jsonResponse(200, user);
      return jsonResponse(200, {
        items: [user],
        pagination: { page: 1, limit: 1, total: 4, totalPages: 4 },
      });
    });

    const list = await listAdminUsers({ page: 1, limit: 1, status: "active" });
    expect(list.pagination.total).toBe(4);
    expect(list.items[0]).not.toHaveProperty("passwordHash");
    const detail = await getAdminUser(user.id);
    expect(detail.email).toBe(user.email);
    const role = await updateAdminUserRole(user.id, "MODERATOR");
    expect(role.globalRole).toBe("MODERATOR");
    const disabled = await updateAdminUserStatus(user.id, true);
    expect(disabled.disabledAt).toBe("2026-12-04T10:00:00.000Z");

    expect(calls.map((call) => call.body)).toEqual([
      null,
      null,
      { globalRole: "MODERATOR" },
      { disabled: true },
    ]);
    expect(calls.every((call) => call.authorization === "Bearer memory-access-token")).toBe(true);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe("memory-access-token");
  });

  it("refreshes once after 401 and surfaces a conflict code", async () => {
    let listCalls = 0;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlOf(input);
      if (url.endsWith("/api/auth/refresh")) {
        return jsonResponse(200, { accessToken: "next-access-token", tokenType: "Bearer" });
      }
      if (url.includes("/api/admin/users") && (init?.method ?? "GET") === "GET") {
        listCalls += 1;
        if (listCalls === 1) return jsonResponse(401, { message: "Unauthorized" });
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer next-access-token");
        return jsonResponse(200, { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
      }
      return jsonResponse(409, {
        statusCode: 409,
        message: "At least one active super administrator must remain",
        code: "LAST_ACTIVE_SUPER_ADMIN",
        stack: "PrismaClientKnownRequestError",
      });
    });

    await expect(listAdminUsers({ page: 1, limit: 20 })).resolves.toMatchObject({ items: [] });
    expect(listCalls).toBe(2);
    expect(getAccessToken()).toBe("next-access-token");

    await expect(updateAdminUserStatus(user.id, true)).rejects.toMatchObject({
      kind: "conflict",
      status: 409,
      code: "LAST_ACTIVE_SUPER_ADMIN",
    });
  });
});
