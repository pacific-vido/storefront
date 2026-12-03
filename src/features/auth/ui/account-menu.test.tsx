// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, resetAuthSessionForTests, useAuth } from "@/features/auth";
import { ThemeProvider } from "@/shared/ui";
import { AccountMenu } from "./account-menu";

const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => "/dashboard",
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const account = {
  id: "6d5f6c1a-1c2b-4d3e-8f90-123456789abc",
  email: "ada@example.com",
  displayName: "Ada",
  globalRole: "USER",
  emailVerified: true,
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function Probe({ includeAccountLinks = false }: { includeAccountLinks?: boolean }) {
  const auth = useAuth();
  return (
    <>
      <p>{auth.status}</p>
      <AccountMenu includeAccountLinks={includeAccountLinks} />
    </>
  );
}

describe("account menu", () => {
  let role = "USER";

  beforeEach(() => {
    role = "USER";
    resetAuthSessionForTests();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/auth/refresh")) {
        return jsonResponse(200, { accessToken: "memory-access-token", tokenType: "Bearer", expiresIn: 900 });
      }
      if (url.endsWith("/api/auth/me")) return jsonResponse(200, { ...account, globalRole: role });
      return jsonResponse(500, { message: "unexpected" });
    });
  });

  afterEach(() => {
    cleanup();
    resetAuthSessionForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  function renderMenu(includeAccountLinks = false) {
    return render(
      <ThemeProvider>
        <AuthProvider>
          <Probe includeAccountLinks={includeAccountLinks} />
        </AuthProvider>
      </ThemeProvider>,
    );
  }

  it("hides administration from a user and a moderator", async () => {
    renderMenu();
    expect(await screen.findByText("authenticated")).toBeTruthy();
    expect(screen.queryByText("Administration")).toBeNull();
    expect(screen.queryByRole("link", { name: "Users" })).toBeNull();

    cleanup();
    resetAuthSessionForTests();
    role = "MODERATOR";
    renderMenu(true);
    expect(await screen.findByText("authenticated")).toBeTruthy();
    expect(screen.queryByText("Administration")).toBeNull();
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Users" })).toBeNull();
  });

  it("shows the users item to a super administrator", async () => {
    role = "SUPER_ADMIN";
    renderMenu();
    expect((await screen.findByRole("link", { name: "Users" })).getAttribute("href")).toBe("/admin/users");
    expect(screen.getByText("Administration")).toBeTruthy();
  });
});
