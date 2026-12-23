import { Users } from "lucide-react";
import { describe, expect, it } from "vitest";
import { isNavItemActive, visibleNavigation, workspaceNavigation, type NavSection } from "./navigation";

describe("workspace navigation", () => {
  it("shows workspace and account to every signed-in role", () => {
    for (const role of ["USER", "MODERATOR"] as const) {
      const labels = visibleNavigation(role).map((section) => section.label);
      expect(labels).toEqual(["Workspace", "Account"]);
      expect(visibleNavigation(role).some((section) => section.id === "administration")).toBe(false);
    }
  });

  it("shows administration only to a super administrator", () => {
    const sections = visibleNavigation("SUPER_ADMIN");
    expect(sections.map((section) => section.label)).toEqual(["Workspace", "Account", "Administration"]);
    const users = sections.find((section) => section.id === "administration")?.items[0];
    expect(users).toMatchObject({ href: "/admin/users", label: "Users" });
    expect(workspaceNavigation.find((section) => section.id === "administration")?.role).toBe("SUPER_ADMIN");
  });

  it("includes an extra section from configuration without a shell change", () => {
    const moderation: NavSection = {
      id: "moderation",
      label: "Moderation",
      role: "MODERATOR",
      items: [{ href: "/moderation", label: "Queue", icon: Users }],
    };
    const sections = [...workspaceNavigation, moderation];
    expect(visibleNavigation("USER", sections).map((section) => section.id)).toEqual(["workspace", "account"]);
    expect(visibleNavigation("MODERATOR", sections).map((section) => section.id)).toEqual([
      "workspace",
      "account",
      "moderation",
    ]);
    expect(visibleNavigation("SUPER_ADMIN", sections).map((section) => section.id)).toEqual([
      "workspace",
      "account",
      "administration",
    ]);
  });

  it("shows Rooms to every signed-in role and keeps the item active inside a room", () => {
    for (const role of ["USER", "MODERATOR", "SUPER_ADMIN"] as const) {
      const workspace = visibleNavigation(role).find((section) => section.id === "workspace");
      expect(workspace?.role).toBeUndefined();
      expect(workspace?.items.map((item) => ({ href: item.href, label: item.label }))).toEqual([
        { href: "/dashboard", label: "Dashboard" },
        { href: "/videos", label: "My Videos" },
        { href: "/rooms", label: "Rooms" },
      ]);
    }
    expect(visibleNavigation("SUPER_ADMIN").find((section) => section.id === "administration")?.role).toBe("SUPER_ADMIN");
    expect(isNavItemActive("/rooms", "/rooms")).toBe(true);
    expect(isNavItemActive("/rooms/6d5f6c1a-1c2b-4d3e-8f90-123456789abc", "/rooms")).toBe(true);
    expect(isNavItemActive("/videos", "/videos")).toBe(true);
    expect(isNavItemActive("/videos/upload", "/videos")).toBe(true);
    expect(isNavItemActive("/videos/6d5f6c1a-1c2b-4d3e-8f90-123456789abc", "/videos")).toBe(true);
    expect(isNavItemActive("/rooms", "/dashboard")).toBe(false);
    expect(isNavItemActive("/dashboard", "/rooms")).toBe(false);
    expect(isNavItemActive("/profile", "/rooms")).toBe(false);
    expect(isNavItemActive("/admin/users", "/rooms")).toBe(false);
  });

  it("marks the current route and the admin index", () => {
    expect(isNavItemActive("/dashboard", "/dashboard")).toBe(true);
    expect(isNavItemActive("/dashboard/extra", "/dashboard")).toBe(true);
    expect(isNavItemActive("/profile", "/dashboard")).toBe(false);
    expect(isNavItemActive("/admin", "/admin/users")).toBe(true);
    expect(isNavItemActive("/admin/users", "/admin/users")).toBe(true);
    expect(isNavItemActive("/admin/users/extra", "/admin/users")).toBe(true);
    expect(isNavItemActive("/profile", "/admin/users")).toBe(false);
  });
});
