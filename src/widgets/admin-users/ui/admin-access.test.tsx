// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, resetAuthSessionForTests } from "@/features/auth";
import { ThemeProvider } from "@/shared/ui";
import { AdminIndexRedirect, AdminShell } from "./admin-shell";
import { AdminUsersScreen } from "./admin-users-screen";

const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => "/admin",
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: React.ReactNode }) => <a href={href}>{children}</a>,
}));

const actor = {
  id: "6d5f6c1a-1c2b-4d3e-8f90-123456789abc",
  email: "ada@example.com",
  displayName: "Ada Admin",
  globalRole: "SUPER_ADMIN",
  emailVerified: true,
};

const calls: string[] = [];

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function adminCalls(): string[] {
  return calls.filter((url) => url.includes("/api/admin/users"));
}

describe("admin access", () => {
  let role = "SUPER_ADMIN";
  let holdConfirm = false;
  let releaseConfirm: (response: Response) => void = () => {};

  beforeEach(() => {
    role = "SUPER_ADMIN";
    holdConfirm = false;
    calls.length = 0;
    replace.mockReset();
    resetAuthSessionForTests();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
      const url = urlOf(input);
      calls.push(url);
      if (url.endsWith("/api/auth/refresh")) {
        return jsonResponse(200, { accessToken: "memory-access-token", tokenType: "Bearer", expiresIn: 900 });
      }
      if (url.endsWith("/api/auth/me")) {
        const meCalls = calls.filter((item) => item.endsWith("/api/auth/me")).length;
        if (holdConfirm && meCalls > 1) {
          return new Promise<Response>((resolve) => {
            releaseConfirm = resolve;
          });
        }
        return jsonResponse(200, { ...actor, globalRole: role });
      }
      return jsonResponse(200, { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    });
  });

  afterEach(() => {
    cleanup();
    resetAuthSessionForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  function renderAdmin(child: React.ReactNode = <AdminUsersScreen />) {
    return render(
      <ThemeProvider>
        <AuthProvider>
          <AdminShell>{child}</AdminShell>
        </AuthProvider>
      </ThemeProvider>,
    );
  }

  it("does not redirect or load admin data while the session is starting", async () => {
    let release: (response: Response) => void = () => {};
    vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => {
      release = resolve;
    }));
    renderAdmin();

    expect(screen.getByRole("status").textContent).toContain("Loading your session");
    expect(screen.queryByRole("heading", { name: "User management" })).toBeNull();
    expect(screen.queryByText("Administration")).toBeNull();
    expect(replace).not.toHaveBeenCalled();
    expect(adminCalls()).toEqual([]);

    release(jsonResponse(401, { message: "Unauthorized", accessToken: "memory-access-token" }));
    await screen.findByText("Redirecting to sign in…");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(adminCalls()).toEqual([]);
    expect(document.body.textContent).not.toContain("memory-access-token");
  });

  it("denies a signed-in user and a moderator without calling the admin API", async () => {
    role = "USER";
    renderAdmin();
    expect(await screen.findByRole("heading", { name: "Access denied" })).toBeTruthy();
    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.queryByRole("heading", { name: "User management" })).toBeNull();
    expect(screen.queryByText("Administration")).toBeNull();
    expect(adminCalls()).toEqual([]);
    expect(replace).not.toHaveBeenCalledWith("/admin/users");

    cleanup();
    resetAuthSessionForTests();
    calls.length = 0;
    role = "MODERATOR";
    renderAdmin();
    expect(await screen.findByRole("heading", { name: "Access denied" })).toBeTruthy();
    expect(adminCalls()).toEqual([]);
  });

  it("waits for a confirmed super administrator before loading users or redirecting", async () => {
    holdConfirm = true;
    renderAdmin(<AdminIndexRedirect />);

    expect(await screen.findByText("Checking access…")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "User management" })).toBeNull();
    expect(screen.queryByText("Opening user management…")).toBeNull();
    expect(adminCalls()).toEqual([]);
    expect(replace).not.toHaveBeenCalled();

    releaseConfirm(jsonResponse(200, actor));
    expect(await screen.findByText("Opening user management…")).toBeTruthy();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/users"));
    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.queryByRole("complementary")).toBeNull();
  });
});
