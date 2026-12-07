import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken, setAccessToken } from "./access-token";
import { apiRequest, refreshAccessToken, refreshInLock, resetApiClientForTests } from "./http";
import { API_PATHS } from "./paths";
import { REFRESH_LOCK_NAME } from "./refresh-lock";

const token = "memory-access-token";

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

describe("api client", () => {
  beforeEach(() => {
    resetApiClientForTests();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
  });

  afterEach(() => {
    resetApiClientForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("does not send the access token to register, storage, or another origin", async () => {
    setAccessToken(token);
    const storage = { setItem: vi.fn(), getItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(), key: vi.fn(), length: 0 };
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("sessionStorage", storage);
    vi.stubGlobal("BroadcastChannel", vi.fn());
    let authorization: string | null = "missing";
    let credentials: RequestCredentials | undefined;
    vi.stubGlobal("fetch", (_input: RequestInfo | URL, init?: RequestInit) => {
      authorization = new Headers(init?.headers).get("Authorization");
      credentials = init?.credentials;
      return jsonResponse(201, { message: "Registration successful. Please verify your email." });
    });

    const result = await apiRequest(API_PATHS.register, {
      method: "POST",
      json: { displayName: "Ada", email: "ada@example.com", password: "  correct-horse" },
    });

    expect(result.status).toBe(201);
    expect(authorization).toBeNull();
    expect(credentials).toBe("include");
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(BroadcastChannel).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe(token);

    vi.stubGlobal("fetch", vi.fn());
    await expect(apiRequest("https://evil.test/collect")).rejects.toMatchObject({ kind: "network" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shares one refresh across parallel callers and does not loop after 401", async () => {
    setAccessToken("stale-access-token");
    let refreshCalls = 0;
    let meCalls = 0;
    let release: (response: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
      const url = urlOf(input);
      if (url.endsWith(API_PATHS.refresh)) {
        refreshCalls += 1;
        return pending;
      }
      if (url.endsWith(API_PATHS.me)) {
        meCalls += 1;
        return jsonResponse(401, { message: "Unauthorized", detail: token });
      }
      throw new Error(url);
    });

    const first = apiRequest(API_PATHS.me);
    const second = apiRequest(API_PATHS.me);
    await vi.waitFor(() => {
      expect(meCalls).toBe(2);
      expect(refreshCalls).toBe(1);
    });
    release(jsonResponse(401, { message: "Unauthorized" }));
    await expect(first).rejects.toMatchObject({ kind: "unauthorized" });
    await expect(second).rejects.toMatchObject({ kind: "unauthorized" });
    expect(refreshCalls).toBe(1);
    expect(getAccessToken()).toBeNull();
  });

  it("retries a protected request once after a successful refresh", async () => {
    setAccessToken("stale-access-token");
    let refreshCalls = 0;
    let meCalls = 0;
    vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
      const url = urlOf(input);
      if (url.endsWith(API_PATHS.refresh)) {
        refreshCalls += 1;
        return jsonResponse(200, { accessToken: "next-access-token", tokenType: "Bearer" });
      }
      if (url.endsWith(API_PATHS.me)) {
        meCalls += 1;
        return jsonResponse(401, { message: "Unauthorized" });
      }
      throw new Error(url);
    });

    await expect(apiRequest(API_PATHS.me)).rejects.toMatchObject({ kind: "unauthorized" });
    expect(refreshCalls).toBe(1);
    expect(meCalls).toBe(2);
    expect(getAccessToken()).toBe("next-access-token");
  });

  it("does not refresh again when the refresh endpoint returns 401", async () => {
    let refreshCalls = 0;
    vi.stubGlobal("fetch", () => {
      refreshCalls += 1;
      return jsonResponse(401, { message: "Unauthorized" });
    });

    await expect(refreshAccessToken()).rejects.toMatchObject({ kind: "unauthorized" });
    expect(refreshCalls).toBe(1);
    expect(getAccessToken()).toBeNull();
  });

  it("serializes refresh across tabs with Web Locks and overlaps without it", async () => {
    let cookie = "refresh-1";
    let generation = 1;
    let active = 0;
    let max = 0;

    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(urlOf(input)).toContain(API_PATHS.refresh);
      expect(new Headers(init?.headers).get("Authorization")).toBeNull();
      const presented = cookie;
      active += 1;
      max = Math.max(max, active);
      await new Promise((resolve) => setTimeout(resolve, 15));
      active -= 1;
      if (presented !== cookie) {
        cookie = "";
        return jsonResponse(401, { message: "Unauthorized" });
      }
      generation += 1;
      cookie = `refresh-${generation}`;
      return jsonResponse(200, { accessToken: `access-${generation}`, tokenType: "Bearer" });
    });

    vi.stubGlobal("navigator", {});
    max = 0;
    cookie = "refresh-1";
    generation = 1;
    const unlocked = await Promise.allSettled([refreshInLock(), refreshInLock()]);
    expect(max).toBe(2);
    expect(unlocked.some((item) => item.status === "rejected")).toBe(true);

    let lockName = "";
    let tail = Promise.resolve();
    vi.stubGlobal("navigator", {
      locks: {
        request: (name: string, _options: unknown, callback: () => Promise<unknown>) => {
          lockName = name;
          const run = tail.then(() => callback());
          tail = run.then(
            () => undefined,
            () => undefined,
          );
          return run;
        },
      },
    });
    max = 0;
    cookie = "refresh-1";
    generation = 1;
    const locked = await Promise.all([refreshInLock(), refreshInLock()]);
    expect(lockName).toBe(REFRESH_LOCK_NAME);
    expect(max).toBe(1);
    expect(locked).toEqual(["access-2", "access-3"]);
  });

  it("times out and aborts without a second request", async () => {
    vi.stubGlobal("fetch", (_input: RequestInfo | URL, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) return;
        if (signal.aborted) {
          reject(signal.reason);
          return;
        }
        signal.addEventListener("abort", () => reject(signal.reason));
      });
    });

    await expect(apiRequest(API_PATHS.me, { timeoutMs: 20 })).rejects.toMatchObject({ kind: "timeout" });

    const controller = new AbortController();
    const pending = apiRequest(API_PATHS.login, {
      method: "POST",
      json: { email: "ada@example.com", password: "correct-horse" },
      signal: controller.signal,
      timeoutMs: 5_000,
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ kind: "network" });
  });

  it.each([
    API_PATHS.verifyEmail,
    API_PATHS.resendVerification,
    API_PATHS.forgotPassword,
    API_PATHS.resetPassword,
  ])("does not send a bearer token or refresh after 401 or 400 on %s", async (path) => {
    setAccessToken(token);
    const calls: string[] = [];
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(urlOf(input));
      expect(new Headers(init?.headers).get("Authorization")).toBeNull();
      if (calls.length === 1) {
        return jsonResponse(400, { message: "password is invalid", detail: "SMTP token=raw" });
      }
      return jsonResponse(401, { message: "SMTP secret token=raw-token" });
    });

    await expect(
      apiRequest(path, {
        method: "POST",
        json: { token: "raw-token", email: "ada@example.com", newPassword: "correct-horse" },
      }),
    ).rejects.toMatchObject({ kind: "validation", serverMessage: "password is invalid" });
    expect(calls).toEqual([expect.stringContaining(path)]);
    expect(getAccessToken()).toBe(token);

    await expect(apiRequest(path, { method: "POST", json: { token: "raw-token" } })).rejects.toMatchObject({
      kind: "unauthorized",
      serverMessage: null,
    });
    expect(calls).toHaveLength(2);
    expect(calls.every((url) => url.includes(path))).toBe(true);
  });

  it("keeps an admin error code and maps 404 without a stack", async () => {
    setAccessToken(token);
    vi.stubGlobal("fetch", () =>
      jsonResponse(409, {
        statusCode: 409,
        message: "At least one active super administrator must remain",
        code: "LAST_ACTIVE_SUPER_ADMIN",
        stack: "PrismaClientKnownRequestError",
      }),
    );

    await expect(
      apiRequest("/api/admin/users/user-1/role", { method: "PATCH", json: { globalRole: "USER" } }),
    ).rejects.toMatchObject({
      kind: "conflict",
      status: 409,
      code: "LAST_ACTIVE_SUPER_ADMIN",
      serverMessage: "At least one active super administrator must remain",
    });

    vi.stubGlobal("fetch", () => jsonResponse(404, { message: "User was not found", code: "not a code", stack: "Prisma" }));
    await expect(apiRequest("/api/admin/users/missing")).rejects.toMatchObject({
      kind: "not-found",
      status: 404,
      code: null,
      serverMessage: "User was not found",
    });
  });

  it("returns an empty 204 without calling response.json", async () => {
    setAccessToken(token);
    const json = vi.spyOn(Response.prototype, "json");
    vi.stubGlobal("fetch", (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.method).toBe("DELETE");
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${token}`);
      return new Response(null, { status: 204 });
    });

    await expect(apiRequest("/api/rooms/6d5f6c1a-1c2b-4d3e-8f90-123456789abc", { method: "DELETE" })).resolves.toEqual({
      status: 204,
      body: null,
    });
    expect(json).not.toHaveBeenCalled();
  });
});
