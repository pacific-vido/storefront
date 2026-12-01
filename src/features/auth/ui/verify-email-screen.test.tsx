// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken, resetApiClientForTests, setAccessToken } from "@/shared";
import { ONE_TIME_MARKER, resetOneTimeLinkForTests } from "../model/one-time-link";
import { VerifyEmailScreen } from "./verify-email-screen";

const TOKEN = "BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: React.ReactNode }) => <a href={href}>{children}</a>,
}));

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

function expectSecretHidden(secret: string) {
  expect(document.body.textContent ?? "").not.toContain(secret);
  expect(window.location.href).not.toContain(secret);
  expect(JSON.stringify(window.history.state)).not.toContain(secret);
  expect(document.cookie).not.toContain(secret);
  for (const method of ["log", "info", "debug", "warn", "error"] as const) {
    const calls = vi.mocked(console[method]).mock.calls.flat().map((value) => String(value)).join(" ");
    expect(calls).not.toContain(secret);
  }
}

describe("verify email screen", () => {
  const storageWrites: string[] = [];

  beforeEach(() => {
    storageWrites.length = 0;
    resetOneTimeLinkForTests();
    resetApiClientForTests();
    window.history.replaceState(null, "", "/verify-email");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(console, "debug").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      storageWrites.push(`${key}=${value}`);
    });
  });

  afterEach(() => {
    cleanup();
    resetOneTimeLinkForTests();
    resetApiClientForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("explains a missing token without calling the API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(
      <StrictMode>
        <VerifyEmailScreen />
      </StrictMode>,
    );

    expect(await screen.findByText("Open the verification link from your email.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Resend verification email" }).getAttribute("href")).toBe(
      "/resend-verification",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a malformed token without calling the API and removes it from the URL", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    window.history.replaceState(null, "", "/verify-email?token=not-a-token");
    render(
      <StrictMode>
        <VerifyEmailScreen />
      </StrictMode>,
    );

    expect(await screen.findByText("This verification link is not valid.")).toBeTruthy();
    expect(screen.queryByText("Open the verification link from your email.")).toBeNull();
    expect(window.location.pathname).toBe("/verify-email");
    expect(window.location.search).toBe("");
    expect(fetchMock).not.toHaveBeenCalled();
    expectSecretHidden("not-a-token");
  });

  it("verifies once from a button and keeps a successful refresh from looking like an error", async () => {
    setAccessToken("memory-access-token");
    let calls = 0;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      expect(urlOf(input)).toBe("http://localhost:3000/api/auth/verify-email");
      expect(new Headers(init?.headers).get("Authorization")).toBeNull();
      expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN });
      return jsonResponse(200, { message: "Email verified successfully.", accessToken: "not-a-session" });
    });
    window.history.replaceState(null, "", `/verify-email?token=${TOKEN}`);
    render(
      <StrictMode>
        <VerifyEmailScreen />
      </StrictMode>,
    );

    const button = await screen.findByRole("button", { name: "Verify email" });
    expect(calls).toBe(0);
    expect(window.location.search).toBe("");
    fireEvent.click(button);
    fireEvent.click(button);

    expect(await screen.findByText("Email verified successfully.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    expect(calls).toBe(1);
    expect(getAccessToken()).toBe("memory-access-token");
    expect(window.history.state).toMatchObject({ [ONE_TIME_MARKER]: "email-verified" });
    expectSecretHidden(TOKEN);
    expect(storageWrites.join(" ")).not.toContain(TOKEN);

    cleanup();
    resetOneTimeLinkForTests();
    render(<VerifyEmailScreen />);
    expect(await screen.findByText("Email verified successfully.")).toBeTruthy();
    expect(screen.queryByText("Verification link is invalid or has expired.")).toBeNull();
    expect(calls).toBe(1);
  });

  it("shows an expired link and does not repeat the request", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", () => {
      calls += 1;
      return jsonResponse(400, { message: `Verification link is invalid or has expired. SMTP token=${TOKEN}` });
    });
    window.history.replaceState(null, "", `/verify-email?token=${TOKEN}`);
    render(<VerifyEmailScreen />);
    fireEvent.click(await screen.findByRole("button", { name: "Verify email" }));

    expect(await screen.findByText("Verification link is invalid or has expired.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Verify email" })).toBeNull();
    expect(screen.getByRole("link", { name: "Resend verification email" })).toBeTruthy();
    expect(calls).toBe(1);
    expect(document.body.textContent).not.toContain("SMTP");
    expectSecretHidden(TOKEN);
  });

  it("shows a reused link the same way", async () => {
    vi.stubGlobal("fetch", () => jsonResponse(400, { message: "Verification link is invalid or has expired." }));
    window.history.replaceState(null, "", `/verify-email?token=${TOKEN}`);
    render(<VerifyEmailScreen />);
    fireEvent.click(await screen.findByRole("button", { name: "Verify email" }));
    expect(await screen.findByText("Verification link is invalid or has expired.")).toBeTruthy();
    expect(getAccessToken()).toBeNull();
  });

  it("does not post twice when Strict Mode remounts before the click", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", () => {
      calls += 1;
      return jsonResponse(200, { message: "Email verified successfully." });
    });
    window.history.replaceState(null, "", `/verify-email?token=${TOKEN}`);
    render(
      <StrictMode>
        <VerifyEmailScreen />
      </StrictMode>,
    );
    expect(await screen.findByRole("button", { name: "Verify email" })).toBeTruthy();
    expect(calls).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
    expect(await screen.findByText("Email verified successfully.")).toBeTruthy();
    expect(calls).toBe(1);
  });

  it("explains a lost response without treating it as success", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("SMTP mailbox secret")));
    window.history.replaceState(null, "", `/verify-email?token=${TOKEN}`);
    render(<VerifyEmailScreen />);
    fireEvent.click(await screen.findByRole("button", { name: "Verify email" }));

    expect(await screen.findByText(/If your email is already verified, sign in/)).toBeTruthy();
    expect(screen.queryByText("Email verified successfully.")).toBeNull();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    expect(screen.getByRole("link", { name: "Resend verification email" }).getAttribute("href")).toBe(
      "/resend-verification",
    );
    expect(document.body.textContent).not.toContain("SMTP");
    expectSecretHidden(TOKEN);
  });
});
