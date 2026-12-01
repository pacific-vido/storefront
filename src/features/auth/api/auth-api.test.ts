import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken, resetApiClientForTests, setAccessToken } from "@/shared";
import { changePassword, forgotPassword, resendVerification, resetPassword, updateProfile, verifyEmail } from "./auth-api";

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

describe("auth recovery api", () => {
  beforeEach(() => {
    resetApiClientForTests();
    setAccessToken(token);
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
  });

  afterEach(() => {
    resetApiClientForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("posts each recovery call once without authorization or a session change", async () => {
    const calls: Array<{ url: string; body: unknown; authorization: string | null }> = [];
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: urlOf(input),
        body: init?.body ? JSON.parse(String(init.body)) : null,
        authorization: new Headers(init?.headers).get("Authorization"),
      });
      return jsonResponse(200, { message: "ok", accessToken: "not-used" });
    });

    await verifyEmail("raw-token");
    await resendVerification("ada@example.com");
    await forgotPassword("ada@example.com");
    await resetPassword("raw-token", "correct-horse");

    expect(calls.map((call) => call.url)).toEqual([
      "http://localhost:3000/api/auth/verify-email",
      "http://localhost:3000/api/auth/resend-verification",
      "http://localhost:3000/api/auth/forgot-password",
      "http://localhost:3000/api/auth/reset-password",
    ]);
    expect(calls.map((call) => call.body)).toEqual([
      { token: "raw-token" },
      { email: "ada@example.com" },
      { email: "ada@example.com" },
      { token: "raw-token", newPassword: "correct-horse" },
    ]);
    expect(calls.every((call) => call.authorization === null)).toBe(true);
    expect(getAccessToken()).toBe(token);
  });
});

describe("profile api", () => {
  beforeEach(() => {
    resetApiClientForTests();
    setAccessToken(token);
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
  });

  afterEach(() => {
    resetApiClientForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("patches only the display name and posts the passwords without trimming them", async () => {
    const calls: Array<{ url: string; body: unknown; authorization: string | null }> = [];
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({
        url: urlOf(input),
        body,
        authorization: new Headers(init?.headers).get("Authorization"),
      });
      if (urlOf(input).endsWith("/api/users/me")) {
        return jsonResponse(200, {
          id: "6d5f6c1a-1c2b-4d3e-8f90-123456789abc",
          email: "ada@example.com",
          displayName: body.displayName,
          globalRole: "USER",
          emailVerified: true,
          passwordHash: "secret-hash",
          avatarBucket: "bucket",
        });
      }
      return jsonResponse(200, { message: "Password changed successfully. Please sign in again." });
    });

    const account = await updateProfile("Ada Lovelace");
    await changePassword({ currentPassword: " OldPassword123!", newPassword: " NewPassword123!" });

    expect(account).toEqual({
      id: "6d5f6c1a-1c2b-4d3e-8f90-123456789abc",
      email: "ada@example.com",
      displayName: "Ada Lovelace",
      globalRole: "USER",
      emailVerified: true,
    });
    expect(calls.map((call) => call.body)).toEqual([
      { displayName: "Ada Lovelace" },
      { currentPassword: " OldPassword123!", newPassword: " NewPassword123!" },
    ]);
    expect(calls.every((call) => call.authorization === `Bearer ${token}`)).toBe(true);
    expect(getAccessToken()).toBe(token);
  });

  it("reports a concurrent password change without keeping the server text on the error", async () => {
    vi.stubGlobal("fetch", () => jsonResponse(409, { message: "PrismaClientKnownRequestError: deadlock" }));

    await expect(changePassword({ currentPassword: "OldPassword123!", newPassword: "NewPassword123!" })).rejects.toMatchObject({
      kind: "conflict",
      status: 409,
      message: "conflict",
    });
  });
});
