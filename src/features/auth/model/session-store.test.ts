import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken } from "@/shared";
import { ensureAuthRestored, getAuthSnapshot, resetAuthSessionForTests, signIn, signOut } from "./session-store";

const user = {
  id: "6d5f6c1a-1c2b-4d3e-8f90-123456789abc",
  email: "ada@example.com",
  displayName: "Ada",
  globalRole: "USER",
  emailVerified: true,
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function sessionBody(accessToken: string) {
  return { accessToken, tokenType: "Bearer", expiresIn: 900, user };
}

describe("auth session", () => {
  let cookie: string | null = null;
  let generation = 0;
  let refreshCalls = 0;
  let meCalls = 0;

  beforeEach(() => {
    cookie = null;
    generation = 0;
    refreshCalls = 0;
    meCalls = 0;
    resetAuthSessionForTests();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/auth/login")) {
        generation = 1;
        cookie = "refresh-1";
        return jsonResponse(200, sessionBody("access-1"));
      }
      if (url.endsWith("/api/auth/refresh")) {
        refreshCalls += 1;
        if (init?.credentials !== "include" || !cookie) return jsonResponse(401, { message: "Unauthorized" });
        generation += 1;
        cookie = `refresh-${generation}`;
        return jsonResponse(200, sessionBody(`access-${generation}`));
      }
      if (url.endsWith("/api/auth/me")) {
        meCalls += 1;
        const authorization = new Headers(init?.headers).get("Authorization");
        if (!authorization?.startsWith("Bearer ")) return jsonResponse(401, { message: "Unauthorized" });
        return jsonResponse(200, { ...user, avatar: null });
      }
      if (url.endsWith("/api/auth/logout")) {
        if (init?.credentials !== "include") return jsonResponse(403, { message: "Origin is not allowed." });
        cookie = null;
        return jsonResponse(200, { message: "Logged out successfully." });
      }
      return jsonResponse(500, { message: "unexpected" });
    });
  });

  afterEach(() => {
    resetAuthSessionForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("restores a session after the in-memory token is cleared", async () => {
    const storage = { setItem: vi.fn(), getItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(), key: vi.fn(), length: 0 };
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("sessionStorage", storage);

    await signIn("ada@example.com", "correct-horse");
    expect(getAccessToken()).toBe("access-1");
    expect(refreshCalls).toBe(0);

    resetAuthSessionForTests();
    expect(getAccessToken()).toBeNull();
    expect(getAuthSnapshot().status).toBe("initializing");

    await ensureAuthRestored();

    expect(getAuthSnapshot()).toMatchObject({
      status: "authenticated",
      user: { displayName: "Ada", email: "ada@example.com" },
    });
    expect(getAccessToken()).toBe("access-2");
    expect(refreshCalls).toBe(1);
    expect(meCalls).toBe(1);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("runs one refresh for parallel restore calls and stops after a 401", async () => {
    let release: (response: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/auth/refresh")) {
        refreshCalls += 1;
        return pending;
      }
      if (url.endsWith("/api/auth/me")) {
        meCalls += 1;
        return jsonResponse(200, user);
      }
      return jsonResponse(500, { message: "unexpected" });
    });

    const first = ensureAuthRestored();
    const second = ensureAuthRestored();
    expect(first).toBe(second);
    expect(refreshCalls).toBe(1);
    release(jsonResponse(401, { message: "Unauthorized", stack: "RefreshSessionService.rotate" }));
    await first;

    expect(getAuthSnapshot().status).toBe("unauthenticated");
    expect(getAccessToken()).toBeNull();
    expect(meCalls).toBe(0);
    expect(refreshCalls).toBe(1);

    await ensureAuthRestored();
    expect(refreshCalls).toBe(1);
  });

  it("clears the local session only after the server confirms logout", async () => {
    await signIn("ada@example.com", "correct-horse");
    await signOut();
    expect(getAuthSnapshot().status).toBe("unauthenticated");
    expect(getAccessToken()).toBeNull();
    expect(cookie).toBeNull();

    await signIn("ada@example.com", "correct-horse");
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    await signOut();
    expect(getAuthSnapshot().status).toBe("authenticated");
    expect(getAuthSnapshot().logoutError).toBe(
      "We couldn't confirm sign-out with the server. Your session may still be active.",
    );
    expect(getAccessToken()).toBe("access-1");

    vi.stubGlobal("fetch", () => jsonResponse(500, { message: "Logout could not be completed" }));
    await signOut();
    expect(getAuthSnapshot().status).toBe("authenticated");
    expect(getAccessToken()).toBe("access-1");
    expect(getAuthSnapshot().logoutError).not.toContain("Logout could not be completed");
  });
});
