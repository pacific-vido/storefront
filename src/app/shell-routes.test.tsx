// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, resetAuthSessionForTests } from "@/features/auth";
import { ThemeProvider } from "@/shared/ui";
import { DashboardScreen } from "@/widgets/account-dashboard";
import { resetSidebarPreferenceForTests } from "@/widgets/app-shell";
import AuthLayout from "./(auth)/layout";
import LoginPage from "./(auth)/login/page";
import WorkspaceLayout from "./(workspace)/layout";

const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => "/dashboard",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
    onClick,
    title,
    "aria-current": current,
    "aria-label": label,
  }: {
    href: string;
    children?: React.ReactNode;
    className?: string;
    onClick?: () => void;
    title?: string;
    "aria-current"?: "page";
    "aria-label"?: string;
  }) => (
    <a href={href} className={className} onClick={onClick} title={title} aria-current={current} aria-label={label}>
      {children}
    </a>
  ),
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

describe("shell routes", () => {
  let role = "USER";

  beforeEach(() => {
    role = "USER";
    replace.mockReset();
    resetAuthSessionForTests();
    resetSidebarPreferenceForTests();
    localStorage.clear();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
      const url = urlOf(input);
      if (url.endsWith("/api/auth/refresh")) {
        if (role === "ANON") return jsonResponse(401, { message: "Unauthorized" });
        return jsonResponse(200, { accessToken: "memory-access-token", tokenType: "Bearer", expiresIn: 900 });
      }
      if (url.endsWith("/api/auth/me")) return jsonResponse(200, { ...user, globalRole: role });
      if (url.includes("/api/rooms")) {
        return jsonResponse(200, {
          items: [],
          pagination: { page: 1, limit: 4, total: 0, totalPages: 0 },
        });
      }
      return jsonResponse(500, { message: "unexpected" });
    });
  });

  afterEach(() => {
    cleanup();
    resetAuthSessionForTests();
    resetSidebarPreferenceForTests();
    localStorage.clear();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("keeps the sign-in screen outside the workspace shell", async () => {
    role = "ANON";
    render(
      <ThemeProvider>
        <AuthProvider>
          <AuthLayout>
            <LoginPage />
          </AuthLayout>
        </AuthProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.queryByRole("button", { name: "Open menu" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Hide sidebar" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
    expect(screen.getAllByRole("banner")).toHaveLength(1);
  });

  it("wraps the dashboard in one header and one sidebar", async () => {
    render(
      <ThemeProvider>
        <AuthProvider>
          <WorkspaceLayout>
            <DashboardScreen />
          </WorkspaceLayout>
        </AuthProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeTruthy();
    expect(screen.getByText("Welcome back, Ada")).toBeTruthy();
    expect(screen.getAllByRole("banner")).toHaveLength(1);
    expect(screen.getAllByRole("complementary")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Log out" })).toHaveLength(1);
    expect(within(screen.getByRole("banner")).queryByRole("link", { name: "Dashboard" })).toBeNull();
    expect(screen.getByRole("link", { name: "Dashboard" }).getAttribute("href")).toBe("/dashboard");
    expect(screen.getAllByRole("link", { name: "Profile" }).every((link) => link.getAttribute("href") === "/profile")).toBe(
      true,
    );
    expect(screen.queryByText("Administration")).toBeNull();
    expect(screen.queryByRole("link", { name: "Users" })).toBeNull();
  });

  it("shows administration in the shared shell for a super administrator", async () => {
    role = "SUPER_ADMIN";
    render(
      <ThemeProvider>
        <AuthProvider>
          <WorkspaceLayout>
            <DashboardScreen />
          </WorkspaceLayout>
        </AuthProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeTruthy();
    expect(screen.getByText("Welcome back, Ada")).toBeTruthy();
    expect(screen.getByText("Administration")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Users" }).getAttribute("href")).toBe("/admin/users");
    expect(screen.getAllByRole("banner")).toHaveLength(1);
    expect(within(screen.getByRole("banner")).queryByText("Administration")).toBeNull();
  });
});
