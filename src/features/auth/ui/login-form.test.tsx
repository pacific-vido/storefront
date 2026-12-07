// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken } from "@/shared";
import { Toaster, clearToasts } from "@/shared/ui";
import { resetAuthReturnForTests } from "../model/return-path";
import { endLocalSession, resetAuthSessionForTests } from "../model/session-store";
import { AuthProvider } from "./auth-provider";
import { LoginForm } from "./login-form";

const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: React.ReactNode }) => <a href={href}>{children}</a>,
}));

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

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function installFetch(statusForLogin: number, body: unknown) {
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const url = urlOf(input);
    if (url.endsWith("/api/auth/refresh")) return jsonResponse(401, { message: "Unauthorized" });
    if (url.endsWith("/api/auth/login")) {
      expect(new Headers(init?.headers).get("Authorization")).toBeNull();
      return jsonResponse(statusForLogin, body);
    }
    return jsonResponse(500, { message: "AuthService.login exploded", accessToken: "memory-access-token" });
  });
}

describe("login form", () => {
  beforeEach(() => {
    replace.mockReset();
    resetAuthSessionForTests();
    clearToasts();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
  });

  afterEach(() => {
    cleanup();
    resetAuthSessionForTests();
    resetAuthReturnForTests();
    window.history.replaceState(null, "", "/login");
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("signs in, keeps the access token in memory, and opens the dashboard", async () => {
    const storageWrites: string[] = [];
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      storageWrites.push(`${key}=${value}`);
    });
    installFetch(200, {
      accessToken: "memory-access-token",
      tokenType: "Bearer",
      expiresIn: 900,
      user,
    });
    render(
      <AuthProvider>
        <LoginForm />
      </AuthProvider>,
    );

    expect(screen.getByRole("status").textContent).toContain("Loading your session");
    expect(replace).not.toHaveBeenCalled();
    await screen.findByRole("form", { name: "Sign in" });
    expect(screen.getByRole("link", { name: "Forgot password" }).getAttribute("href")).toBe("/forgot-password");
    expect(screen.getByRole("link", { name: "Create account" }).getAttribute("href")).toBe("/register");

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "Ada@Example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse" } });
    const password = screen.getByLabelText("Password") as HTMLInputElement;
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password.type).toBe("text");
    fireEvent.submit(screen.getByRole("form", { name: "Sign in" }));

    await screen.findByText("Redirecting to your dashboard…");
    expect(getAccessToken()).toBe("memory-access-token");
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/dashboard");
    });
    expect(document.body.textContent).not.toContain("memory-access-token");
    expect(storageWrites.some((entry) => entry.includes("memory-access-token"))).toBe(false);
    expect(localStorage.getItem("accessToken")).toBeNull();
    expect(sessionStorage.getItem("accessToken")).toBeNull();
  });

  it("shows one message for a wrong password and hides server details", async () => {
    installFetch(401, { message: "Invalid email or password.", stack: "at AuthService.login" });
    render(
      <AuthProvider>
        <LoginForm />
      </AuthProvider>,
    );
    await screen.findByRole("form", { name: "Sign in" });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse" } });
    fireEvent.submit(screen.getByRole("form", { name: "Sign in" }));

    expect(await screen.findByText("Email or password is incorrect.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Resend verification email" })).toBeNull();
    expect(document.body.textContent).not.toContain("AuthService");
    expect(document.body.textContent).not.toContain("Invalid email or password.");
    expect(getAccessToken()).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it("explains an unverified email and links to resend", async () => {
    installFetch(403, { message: "user 42 emailVerifiedAt is null" });
    render(
      <AuthProvider>
        <LoginForm />
      </AuthProvider>,
    );
    await screen.findByRole("form", { name: "Sign in" });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse" } });
    fireEvent.submit(screen.getByRole("form", { name: "Sign in" }));

    expect(await screen.findByText("Please verify your email before signing in.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Resend verification email" }).getAttribute("href")).toBe(
      "/resend-verification",
    );
    expect(document.body.textContent).not.toContain("emailVerifiedAt");
    expect(getAccessToken()).toBeNull();
  });

  it("shows the notice left by a password change", async () => {
    installFetch(401, { message: "Unauthorized" });
    render(
      <>
        <Toaster />
        <AuthProvider>
          <LoginForm />
        </AuthProvider>
      </>,
    );
    await screen.findByRole("form", { name: "Sign in" });
    endLocalSession("password-updated");

    expect(await screen.findByText("Password updated. Please sign in again.")).toBeTruthy();
    expect(document.body.textContent).not.toContain("Password changed successfully");
  });

  it("returns to an invitation after sign-in and ignores an external return path", async () => {
    window.history.replaceState(null, "", "/login?returnUrl=%2Finvitations%2Faccept");
    installFetch(200, {
      accessToken: "memory-access-token",
      tokenType: "Bearer",
      expiresIn: 900,
      user,
    });
    const invitation = render(
      <AuthProvider>
        <LoginForm />
      </AuthProvider>,
    );
    await screen.findByRole("form", { name: "Sign in" });
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Create account" }).getAttribute("href")).toBe(
        "/register?returnUrl=%2Finvitations%2Faccept",
      );
    });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse" } });
    fireEvent.submit(screen.getByRole("form", { name: "Sign in" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/invitations/accept"));
    expect(replace).not.toHaveBeenCalledWith("/dashboard");
    invitation.unmount();

    replace.mockReset();
    resetAuthSessionForTests();
    window.history.replaceState(null, "", "/login?returnUrl=https%3A%2F%2Fevil.example%2Fphish");
    render(
      <AuthProvider>
        <LoginForm />
      </AuthProvider>,
    );
    await screen.findByRole("form", { name: "Sign in" });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse" } });
    fireEvent.submit(screen.getByRole("form", { name: "Sign in" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
    expect(replace).not.toHaveBeenCalledWith("https://evil.example/phish");
  });
});
