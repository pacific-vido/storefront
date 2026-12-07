// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, resetAuthSessionForTests } from "@/features/auth";
import { clearRoomNotice, getRoomNotice } from "@/features/rooms";
import { resetInvitationTokenForTests, resetRoomMemberApiForTests } from "@/features/room-members";
import { ThemeProvider, Toaster, clearToasts } from "@/shared/ui";
import { AcceptInvitationScreen } from "./accept-invitation-screen";

const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => "/invitations/accept",
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: React.ReactNode }) => <a href={href}>{children}</a>,
}));

const token = "c".repeat(43);
const roomId = "33333333-3333-4333-8333-333333333333";

function account(emailVerified = true) {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    email: "grace@example.com",
    displayName: "Grace",
    globalRole: "USER",
    emailVerified,
  };
}

const room = {
  id: roomId,
  title: "Personal training",
  description: "Notes",
  ownerId: "11111111-1111-4111-8111-111111111111",
  myRole: "EDITOR",
  createdAt: "2026-12-04T12:00:00.000Z",
  updatedAt: "2026-12-05T12:00:00.000Z",
  token,
};

describe("accept invitation", () => {
  const calls: Array<{ url: string; method: string; body: unknown }> = [];
  let user = account();
  let refreshStatus = 200;
  let acceptStatus = 200;

  beforeEach(() => {
    calls.length = 0;
    user = account();
    refreshStatus = 200;
    acceptStatus = 200;
    clearRoomNotice();
    clearToasts();
    replace.mockReset();
    resetAuthSessionForTests();
    resetInvitationTokenForTests();
    resetRoomMemberApiForTests();
    window.history.replaceState(null, "", `/invitations/accept?token=${token}`);
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => new AbortController().signal);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(urlOf(input));
      const method = init?.method ?? "GET";
      const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : null;
      calls.push({ url: url.pathname, method, body });
      if (url.pathname === "/api/auth/refresh") {
        if (refreshStatus !== 200) return jsonResponse(refreshStatus, { message: "Unauthorized" });
        return jsonResponse(200, { accessToken: "memory-access-token", tokenType: "Bearer", expiresIn: 900 });
      }
      if (url.pathname === "/api/auth/me") return jsonResponse(200, user);
      if (url.pathname === "/api/rooms/invitations/accept") {
        if (acceptStatus !== 200) return jsonResponse(acceptStatus, { message: "Invitation is invalid or has expired." });
        return jsonResponse(200, room);
      }
      return jsonResponse(500, { message: "unexpected" });
    });
  });

  afterEach(() => {
    cleanup();
    resetAuthSessionForTests();
    resetInvitationTokenForTests();
    resetRoomMemberApiForTests();
    window.history.replaceState(null, "", "/invitations/accept");
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function renderScreen() {
    return render(
      <ThemeProvider>
        <Toaster />
        <AuthProvider>
          <AcceptInvitationScreen />
        </AuthProvider>
      </ThemeProvider>,
    );
  }

  it("sends a signed-in person to the room and does not keep the token on screen", async () => {
    renderScreen();
    expect(await screen.findByText("Accepting invitation…")).toBeTruthy();
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/rooms/${roomId}`));
    expect(calls.find((call) => call.url === "/api/rooms/invitations/accept")?.body).toEqual({ token });
    expect(getRoomNotice()).toBe("Invitation accepted.");
    expect(window.location.search).not.toContain("token");
    expect(document.body.textContent).not.toContain(token);
    expect(window.localStorage.getItem("token")).toBeNull();
    expect(window.sessionStorage.getItem("token")).toBeNull();
  });

  it("does not accept until the person signs in, and returns them to this page", async () => {
    refreshStatus = 401;
    renderScreen();
    expect(await screen.findByText("Redirecting to sign in…")).toBeTruthy();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?returnUrl=%2Finvitations%2Faccept"));
    expect(calls.some((call) => call.url === "/api/rooms/invitations/accept")).toBe(false);
    expect(window.location.href).not.toContain(token);
    expect(document.body.textContent).not.toContain(token);
  });

  it("asks for email confirmation and does not spend the invitation", async () => {
    user = account(false);
    renderScreen();
    expect(await screen.findByRole("heading", { name: "Confirm your email" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Resend verification email" }).getAttribute("href")).toBe(
      "/resend-verification?returnUrl=%2Finvitations%2Faccept",
    );
    expect(calls.some((call) => call.url === "/api/rooms/invitations/accept")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "I've confirmed my email" }));
    expect(await screen.findByText("Email is still not confirmed.")).toBeTruthy();
    expect(calls.some((call) => call.url === "/api/rooms/invitations/accept")).toBe(false);
  });

  it("shows one invalid-invitation screen for a rejected token", async () => {
    acceptStatus = 400;
    renderScreen();
    expect(await screen.findByRole("heading", { name: "This invitation is invalid or has expired." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to home" }).getAttribute("href")).toBe("/dashboard");
    expect(replace).not.toHaveBeenCalledWith(`/rooms/${roomId}`);
    expect(document.body.textContent).not.toContain(token);
  });

  it("does not post a malformed token", async () => {
    window.history.replaceState(null, "", "/invitations/accept?token=short");
    renderScreen();
    expect(await screen.findByRole("heading", { name: "This invitation link is not valid." })).toBeTruthy();
    expect(calls.some((call) => call.url === "/api/rooms/invitations/accept")).toBe(false);
    expect(window.location.search).not.toContain("token");
  });

  it("retries a network failure without dropping the invitation", async () => {
    acceptStatus = 500;
    renderScreen();
    expect(await screen.findByRole("heading", { name: "The invitation could not be accepted" })).toBeTruthy();
    acceptStatus = 200;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/rooms/${roomId}`));
    expect(calls.filter((call) => call.url === "/api/rooms/invitations/accept")).toHaveLength(2);
  });
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}
