// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, resetAuthSessionForTests, updateProfile } from "@/features/auth";
import { getAccessToken } from "@/shared";
import { ThemeProvider } from "@/shared/ui";
import { DashboardScreen } from "./dashboard-screen";

const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => "/dashboard",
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
  avatar: null,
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

describe("dashboard", () => {
  beforeEach(() => {
    replace.mockReset();
    resetAuthSessionForTests();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
  });

  afterEach(() => {
    cleanup();
    resetAuthSessionForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  function renderDashboard() {
    return render(
      <ThemeProvider>
        <AuthProvider>
          <DashboardScreen />
        </AuthProvider>
      </ThemeProvider>,
    );
  }

  it("shows a loading state and does not redirect while the session is starting", async () => {
    let release: (response: Response) => void = () => {};
    vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => {
      release = resolve;
    }));
    renderDashboard();

    expect(screen.getByRole("status").textContent).toContain("Loading your session");
    expect(screen.queryByText("Ada")).toBeNull();
    expect(replace).not.toHaveBeenCalled();

    release(jsonResponse(401, { message: "Unauthorized", accessToken: "memory-access-token" }));
    await screen.findByText("Redirecting to sign in…");
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/login");
    });
    expect(document.body.textContent).not.toContain("memory-access-token");
  });

  it("shows the signed-in person and signs out only when the server confirms it", async () => {
    let logoutMode: "ok" | "network" = "ok";
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlOf(input);
      if (url.endsWith("/api/auth/refresh")) {
        return jsonResponse(200, {
          accessToken: "memory-access-token",
          tokenType: "Bearer",
          expiresIn: 900,
          user,
        });
      }
      if (url.endsWith("/api/auth/me")) {
        const authorization = new Headers(init?.headers).get("Authorization");
        if (authorization !== "Bearer memory-access-token") return jsonResponse(401, { message: "Unauthorized" });
        return jsonResponse(200, user);
      }
      if (url.endsWith("/api/auth/logout")) {
        if (logoutMode === "network") return Promise.reject(new TypeError("Failed to fetch"));
        return jsonResponse(200, { message: "Logged out successfully." });
      }
      return jsonResponse(500, { message: "secret stack" });
    });

    renderDashboard();
    expect(await screen.findByRole("heading", { name: "Hello, Ada" })).toBeTruthy();
    expect(screen.getByText("ada@example.com")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Profile" }).getAttribute("href")).toBe("/profile");
    expect(screen.queryByText("Administration")).toBeNull();
    expect(screen.queryByRole("link", { name: "Users" })).toBeNull();
    expect(document.body.textContent).not.toContain("memory-access-token");
    expect(localStorage.getItem("accessToken")).toBeNull();
    expect(getAccessToken()).toBe("memory-access-token");

    logoutMode = "network";
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(
      await screen.findByText("We couldn't confirm sign-out with the server. Your session may still be active."),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Hello, Ada" })).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe("memory-access-token");
    expect(document.body.textContent).not.toContain("Failed to fetch");

    logoutMode = "ok";
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));
    await screen.findByText("Redirecting to sign in…");
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/login");
    });
    expect(getAccessToken()).toBeNull();
  });

  it("shows a renamed account on the dashboard without another refresh", async () => {
    let refreshCalls = 0;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlOf(input);
      if (url.endsWith("/api/auth/refresh")) {
        refreshCalls += 1;
        return jsonResponse(200, {
          accessToken: "memory-access-token",
          tokenType: "Bearer",
          expiresIn: 900,
          user,
        });
      }
      if (url.endsWith("/api/auth/me")) return jsonResponse(200, user);
      if (url.endsWith("/api/users/me")) {
        expect(JSON.parse(String(init?.body))).toEqual({ displayName: "Ada Lovelace" });
        return jsonResponse(200, { ...user, displayName: "Ada Lovelace" });
      }
      return jsonResponse(500, { message: "secret stack" });
    });

    renderDashboard();
    expect(await screen.findByRole("heading", { name: "Hello, Ada" })).toBeTruthy();
    const refreshes = refreshCalls;
    await updateProfile("Ada Lovelace");

    expect(await screen.findByRole("heading", { name: "Hello, Ada Lovelace" })).toBeTruthy();
    expect(screen.getByText("ada@example.com")).toBeTruthy();
    expect(refreshCalls).toBe(refreshes);
    expect(getAccessToken()).toBe("memory-access-token");
  });

  it("shows administration to a super administrator", async () => {
    const admin = { ...user, globalRole: "SUPER_ADMIN" };
    vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
      const url = urlOf(input);
      if (url.endsWith("/api/auth/refresh")) {
        return jsonResponse(200, {
          accessToken: "memory-access-token",
          tokenType: "Bearer",
          expiresIn: 900,
          user: admin,
        });
      }
      if (url.endsWith("/api/auth/me")) return jsonResponse(200, admin);
      return jsonResponse(500, { message: "secret stack" });
    });

    renderDashboard();
    expect(await screen.findByRole("link", { name: "Users" })).toBeTruthy();
    expect(screen.getByText("Administration")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Users" }).getAttribute("href")).toBe("/admin/users");
  });
});
