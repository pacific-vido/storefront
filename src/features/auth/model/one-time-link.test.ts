// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetApiClientForTests } from "@/shared";
import {
  ONE_TIME_MARKER,
  captureEmailVerificationToken,
  capturePasswordResetToken,
  isOneTimeToken,
  rememberOneTimeMarker,
  resetOneTimeLinkForTests,
  submitEmailVerification,
  submitPasswordReset,
} from "./one-time-link";

const TOKEN = "BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("one-time links", () => {
  beforeEach(() => {
    resetOneTimeLinkForTests();
    resetApiClientForTests();
    window.history.replaceState(null, "", "/verify-email");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
  });

  afterEach(() => {
    resetOneTimeLinkForTests();
    resetApiClientForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("accepts only a 43 character base64url token", () => {
    expect(TOKEN).toHaveLength(43);
    expect(isOneTimeToken(TOKEN)).toBe(true);
    expect(isOneTimeToken("short")).toBe(false);
    expect(isOneTimeToken(`${TOKEN}=`)).toBe(false);
    expect(isOneTimeToken(`${TOKEN} `)).toBe(false);
    expect(isOneTimeToken("")).toBe(false);
  });

  it("strips the token once and keeps the same view when capture runs again", () => {
    window.history.replaceState(
      {
        __NA: true,
        __PRIVATE_NEXTJS_INTERNALS_TREE: {
          renderedSearch: `?token=${TOKEN}`,
          tree: ["", {}, null, null, `?token=${TOKEN}`],
        },
      },
      "",
      `/verify-email?token=${TOKEN}`,
    );
    expect(captureEmailVerificationToken().status).toBe("ready");
    expect(window.location.search).toBe("");
    expect(window.location.href).not.toContain(TOKEN);
    expect(JSON.stringify(window.history.state)).not.toContain(TOKEN);
    expect(JSON.stringify(window.history.state)).not.toContain("token=");
    expect(captureEmailVerificationToken().status).toBe("ready");
  });

  it("keeps a malformed result across a second capture", () => {
    window.history.replaceState(null, "", "/verify-email?token=not-a-token");
    expect(captureEmailVerificationToken().status).toBe("malformed");
    expect(window.location.search).toBe("");
    expect(captureEmailVerificationToken().status).toBe("malformed");
  });

  it("shares one verification request across overlapping submits", async () => {
    window.history.replaceState(null, "", `/verify-email?token=${TOKEN}`);
    captureEmailVerificationToken();
    let calls = 0;
    let release: (response: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal("fetch", (_input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      expect(new Headers(init?.headers).get("Authorization")).toBeNull();
      expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN });
      return pending;
    });

    const first = submitEmailVerification();
    const second = submitEmailVerification();
    expect(calls).toBe(1);
    release(jsonResponse(200, { message: "Email verified successfully." }));
    await expect(first).resolves.toMatchObject({ status: "success" });
    await expect(second).resolves.toMatchObject({ status: "success" });
    expect(calls).toBe(1);
    await expect(submitEmailVerification()).resolves.toMatchObject({ status: "success" });
    expect(calls).toBe(1);
  });

  it("does not post a verification token again after it was rejected", async () => {
    window.history.replaceState(null, "", `/verify-email?token=${TOKEN}`);
    captureEmailVerificationToken();
    let calls = 0;
    vi.stubGlobal("fetch", () => {
      calls += 1;
      return jsonResponse(400, { message: `secret SMTP token=${TOKEN}` });
    });

    await expect(submitEmailVerification()).resolves.toMatchObject({ status: "invalid" });
    await expect(submitEmailVerification()).resolves.toMatchObject({ status: "invalid" });
    expect(calls).toBe(1);
  });

  it("sends the first reset password once when submit overlaps", async () => {
    window.history.replaceState(null, "", `/reset-password?token=${TOKEN}`);
    capturePasswordResetToken();
    const bodies: unknown[] = [];
    let release: (response: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal("fetch", (_input: RequestInfo | URL, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      expect(new Headers(init?.headers).get("Authorization")).toBeNull();
      return pending;
    });

    const first = submitPasswordReset("correct-horse-1");
    const second = submitPasswordReset("correct-horse-2");
    expect(bodies).toEqual([{ token: TOKEN, newPassword: "correct-horse-1" }]);
    release(jsonResponse(200, { message: "Password reset successfully. Please sign in again." }));
    await expect(first).resolves.toMatchObject({ status: "success" });
    await expect(second).resolves.toMatchObject({ status: "success" });
    expect(bodies).toHaveLength(1);
    rememberOneTimeMarker("password-reset");
    expect(window.history.state).toMatchObject({ [ONE_TIME_MARKER]: "password-reset" });
    expect(JSON.stringify(window.history.state)).not.toContain(TOKEN);
    expect(JSON.stringify(window.history.state)).not.toContain("correct-horse");
  });

  it("lets a rejected password be tried again and then stops", async () => {
    window.history.replaceState(null, "", `/reset-password?token=${TOKEN}`);
    capturePasswordResetToken();
    let calls = 0;
    vi.stubGlobal("fetch", () => {
      calls += 1;
      if (calls === 1) return jsonResponse(400, { message: "password is invalid" });
      return jsonResponse(400, { message: "Password reset link is invalid or has expired." });
    });

    await expect(submitPasswordReset("ada@example.com")).resolves.toMatchObject({ status: "password-rejected" });
    await expect(submitPasswordReset("correct-horse-1")).resolves.toMatchObject({ status: "invalid" });
    await expect(submitPasswordReset("correct-horse-2")).resolves.toMatchObject({ status: "invalid" });
    expect(calls).toBe(2);
  });
});
