import { FolderLock, Video, LayoutDashboard, UserRound, Users, type LucideIcon } from "lucide-react";
import type { GlobalRoleName } from "@/entities/user";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export interface NavSection {
  id: string;
  label: string;
  items: readonly NavItem[];
  /** When set, the section is visible only for this global role. */
  role?: GlobalRoleName;
}

/** Signed-in navigation. Add a section here; AppShell does not hardcode the items. */
export const workspaceNavigation: readonly NavSection[] = [
  {
    id: "workspace",
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/videos", label: "My Videos", icon: Video },
      { href: "/rooms", label: "Rooms", icon: FolderLock },
    ],
  },
  {
    id: "account",
    label: "Account",
    items: [{ href: "/profile", label: "Profile", icon: UserRound }],
  },
  {
    id: "administration",
    label: "Administration",
    role: "SUPER_ADMIN",
    items: [{ href: "/admin/users", label: "Users", icon: Users }],
  },
];

export function visibleNavigation(
  role: GlobalRoleName,
  sections: readonly NavSection[] = workspaceNavigation,
): NavSection[] {
  return sections.filter((section) => section.role === undefined || section.role === role);
}

export function isNavItemActive(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  if (href === "/admin/users") return pathname === "/admin" || pathname.startsWith("/admin/");
  return pathname.startsWith(`${href}/`);
}
