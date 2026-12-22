// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, refreshCurrentAccount, resetAuthSessionForTests } from "@/features/auth";
import { getAccessToken } from "@/shared";
import { ThemeProvider, Toaster, clearToasts } from "@/shared/ui";
import { SIDEBAR_COLLAPSED_KEY, resetSidebarPreferenceForTests } from "../model/sidebar-preference";
import { AppShell } from "./app-shell";

const replace = vi.hoisted(() => vi.fn());
const navigation = vi.hoisted(() => ({ pathname: "/dashboard" }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => navigation.pathname,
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

describe("app shell", () => {
  let role = "USER";
  const calls: string[] = [];

  beforeEach(() => {
    role = "USER";
    calls.length = 0;
    navigation.pathname = "/dashboard";
    replace.mockReset();
    resetAuthSessionForTests();
    resetSidebarPreferenceForTests();
    clearToasts();
    localStorage.clear();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
  });

  afterEach(() => {
    cleanup();
    resetAuthSessionForTests();
    resetSidebarPreferenceForTests();
    localStorage.clear();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  function installFetch(logoutMode: "ok" | "network" = "ok") {
    vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
      const url = urlOf(input);
      calls.push(url);
      if (url.endsWith("/api/auth/refresh")) {
        return jsonResponse(200, { accessToken: "memory-access-token", tokenType: "Bearer", expiresIn: 900 });
      }
      if (url.endsWith("/api/auth/me")) return jsonResponse(200, { ...user, globalRole: role });
      if (url.endsWith("/api/auth/logout")) {
        if (logoutMode === "network") return Promise.reject(new TypeError("Failed to fetch"));
        return jsonResponse(200, { message: "Logged out successfully." });
      }
      return jsonResponse(500, { message: "unexpected" });
    });
  }

  function renderShell(child: React.ReactNode = <p>Workspace content</p>) {
    return render(
      <ThemeProvider>
        <Toaster />
        <AuthProvider>
          <AppShell>{child}</AppShell>
        </AuthProvider>
      </ThemeProvider>,
    );
  }

  it("hides protected content while the session is starting and redirects without one", async () => {
    let release: (response: Response) => void = () => {};
    vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => {
      release = resolve;
    }));
    renderShell(<p>Workspace content</p>);

    expect(screen.getByRole("status").textContent).toContain("Loading your session");
    expect(screen.queryByText("Workspace content")).toBeNull();
    expect(screen.queryByText("Ada")).toBeNull();
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(replace).not.toHaveBeenCalled();

    release(jsonResponse(401, { message: "Unauthorized", accessToken: "memory-access-token" }));
    await screen.findByText("Redirecting to sign in…");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("Workspace content")).toBeNull();
    expect(document.body.textContent).not.toContain("memory-access-token");
  });

  it("keeps dashboard and profile in the sidebar and administration out of the header", async () => {
    installFetch();
    renderShell();

    expect(await screen.findByText("Workspace content")).toBeTruthy();
    expect(screen.getAllByRole("banner")).toHaveLength(1);
    expect(screen.getAllByRole("complementary")).toHaveLength(1);
    expect(screen.getAllByRole("navigation", { name: "Main" })).toHaveLength(1);

    const header = screen.getByRole("banner");
    expect(within(header).getByRole("link", { name: "Pacificvido" }).getAttribute("href")).toBe("/dashboard");
    expect(within(header).queryByRole("link", { name: "Dashboard" })).toBeNull();
    expect(within(header).queryByRole("link", { name: "Profile" })).toBeNull();
    expect(within(header).queryByText("Administration")).toBeNull();
    expect(within(header).getByRole("button", { name: "Log out" })).toBeTruthy();
    expect(within(header).getByText("Ada")).toBeTruthy();
    expect(within(header).getByRole("button", { name: "Switch to dark theme" })).toBeTruthy();

    const sidebar = screen.getByRole("complementary", { name: "Sidebar" });
    expect(within(sidebar).getByRole("link", { name: "Dashboard" }).getAttribute("href")).toBe("/dashboard");
    expect(within(sidebar).getByRole("link", { name: "Rooms" }).getAttribute("href")).toBe("/rooms");
    expect(within(sidebar).getByRole("link", { name: "My Videos" }).getAttribute("href")).toBe("/videos");
    expect(within(sidebar).getByRole("link", { name: "Profile" }).getAttribute("href")).toBe("/profile");
    expect(within(sidebar).queryByText("Administration")).toBeNull();
    expect(within(sidebar).queryByRole("link", { name: "Users" })).toBeNull();
    expect(calls.some((url) => url.includes("/api/admin/"))).toBe(false);
  });

  it("hides administration from a moderator", async () => {
    role = "MODERATOR";
    installFetch();
    renderShell();
    expect(await screen.findByRole("link", { name: "Dashboard" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Rooms" }).getAttribute("href")).toBe("/rooms");
    expect(screen.queryByText("Administration")).toBeNull();
    expect(screen.queryByRole("link", { name: "Users" })).toBeNull();
    expect(calls.some((url) => url.includes("/api/admin/"))).toBe(false);
  });

  it("shows administration only to a super administrator", async () => {
    role = "SUPER_ADMIN";
    installFetch();
    renderShell();
    const users = await screen.findByRole("link", { name: "Users" });
    expect(users.getAttribute("href")).toBe("/admin/users");
    expect(screen.getByRole("link", { name: "Rooms" }).getAttribute("href")).toBe("/rooms");
    expect(screen.getByText("Administration")).toBeTruthy();
    expect(within(screen.getByRole("banner")).queryByText("Administration")).toBeNull();
    expect(calls.some((url) => url.includes("/api/admin/"))).toBe(false);
  });

  it("removes administration when the signed-in role is no longer super admin", async () => {
    role = "SUPER_ADMIN";
    installFetch();
    renderShell(<p>Workspace content</p>);
    expect(await screen.findByText("Administration")).toBeTruthy();

    role = "USER";
    await refreshCurrentAccount();
    await waitFor(() => expect(screen.queryByText("Administration")).toBeNull());
    expect(screen.queryByRole("link", { name: "Users" })).toBeNull();
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeTruthy();
    expect(screen.getByText("Workspace content")).toBeTruthy();
    expect(replace).not.toHaveBeenCalledWith("/login");
    expect(calls.some((url) => url.includes("/api/admin/"))).toBe(false);
  });

  it("highlights the active route", async () => {
    navigation.pathname = "/profile";
    installFetch();
    renderShell();
    const profile = await screen.findByRole("link", { name: "Profile" });
    expect(profile.getAttribute("aria-current")).toBe("page");
    expect(profile.className).toContain("bg-brand-soft");
    expect(profile.querySelector("svg")?.classList.contains("text-brand")).toBe(true);
    const dashboard = screen.getByRole("link", { name: "Dashboard" });
    expect(dashboard.getAttribute("aria-current")).toBeNull();
    expect(dashboard.className).toContain("hover:bg-secondary");
  });

  it("collapses and expands the sidebar without storing account data", async () => {
    installFetch();
    renderShell();
    const sidebar = await screen.findByRole("complementary", { name: "Sidebar" });
    expect(sidebar.getAttribute("data-collapsed")).toBe("false");
    expect(sidebar.className).toContain("w-64");
    expect(sidebar.parentElement?.className).toContain("hidden");
    expect(sidebar.parentElement?.className).toContain("md:flex");
    expect(screen.getByRole("button", { name: "Open menu" }).className).toContain("md:hidden");
    const hideSidebar = within(screen.getByRole("banner")).getByRole("button", { name: "Hide sidebar" });
    expect(hideSidebar.className).toContain("md:inline-flex");
    expect(hideSidebar.compareDocumentPosition(within(screen.getByRole("banner")).getByRole("link", { name: "Pacificvido" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.getElementById("content")?.className).toContain("min-w-0");

    fireEvent.click(screen.getByRole("button", { name: "Hide sidebar" }));
    expect(sidebar.getAttribute("data-collapsed")).toBe("true");
    expect(sidebar.className).toContain("w-0");
    expect(sidebar.getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Rooms" })).toBeNull();
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe("1");
    expect(localStorage.getItem("accessToken")).toBeNull();
    for (const key of Object.keys(localStorage)) {
      const value = localStorage.getItem(key) ?? "";
      expect(value).not.toContain("ada@example.com");
      expect(value).not.toContain("memory-access-token");
      expect(value).not.toContain("SUPER_ADMIN");
      expect(value).not.toContain("USER");
    }

    fireEvent.click(screen.getByRole("button", { name: "Show sidebar" }));
    expect(sidebar.getAttribute("data-collapsed")).toBe("false");
    expect(screen.getByRole("link", { name: "Dashboard" }).getAttribute("title")).toBeNull();
    expect(screen.getByRole("link", { name: "Rooms" }).getAttribute("title")).toBeNull();
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe("0");
  });

  it("restores the collapsed preference after remount", async () => {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    installFetch();
    renderShell();
    await screen.findByRole("button", { name: "Show sidebar" });
    const sidebar = document.getElementById("workspace-sidebar");
    expect(sidebar?.getAttribute("data-collapsed")).toBe("true");
    expect(screen.getByRole("button", { name: "Show sidebar" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
  });

  it("opens the mobile menu and closes it from a link, the close button, and Escape", async () => {
    installFetch();
    renderShell();
    expect(await screen.findByRole("link", { name: "Dashboard" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("ada@example.com")).toBeTruthy();
    expect(within(dialog).getByRole("navigation", { name: "Main" })).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "Rooms" }).getAttribute("href")).toBe("/rooms");
    expect(within(dialog).getByRole("link", { name: "My Videos" }).getAttribute("href")).toBe("/videos");
    expect(document.querySelectorAll("header")).toHaveLength(1);

    fireEvent.click(within(dialog).getByRole("link", { name: "Profile" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Close menu" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps Rooms active inside a room without activating the other items", async () => {
    navigation.pathname = "/rooms/6d5f6c1a-1c2b-4d3e-8f90-123456789abc";
    installFetch();
    renderShell();
    const rooms = await screen.findByRole("link", { name: "Rooms" });
    expect(rooms.getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Dashboard" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("link", { name: "Profile" }).getAttribute("aria-current")).toBeNull();
    expect(screen.queryByRole("link", { name: "Users" })).toBeNull();
  });

  it("signs out only when the server confirms it", async () => {
    let logoutMode: "ok" | "network" = "network";
    vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
      const url = urlOf(input);
      if (url.endsWith("/api/auth/refresh")) {
        return jsonResponse(200, { accessToken: "memory-access-token", tokenType: "Bearer", expiresIn: 900 });
      }
      if (url.endsWith("/api/auth/me")) return jsonResponse(200, user);
      if (url.endsWith("/api/auth/logout")) {
        if (logoutMode === "network") return Promise.reject(new TypeError("Failed to fetch"));
        return jsonResponse(200, { message: "Logged out successfully." });
      }
      return jsonResponse(500, { message: "secret stack" });
    });

    renderShell(<h1>Hello, Ada</h1>);
    expect(await screen.findByRole("heading", { name: "Hello, Ada" })).toBeTruthy();
    expect(getAccessToken()).toBe("memory-access-token");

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
    expect(screen.queryByRole("heading", { name: "Hello, Ada" })).toBeNull();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(getAccessToken()).toBeNull();
  });
});
