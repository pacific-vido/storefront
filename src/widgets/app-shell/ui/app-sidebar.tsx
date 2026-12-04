"use client";

import type { NavSection } from "../model/navigation";
import { SidebarNav } from "./sidebar-nav";

const sidebarClass = {
  expanded:
    "hidden h-full w-64 shrink-0 flex-col overflow-x-hidden overflow-y-auto border-r border-border bg-surface transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex",
  collapsed:
    "hidden h-full w-[4.5rem] shrink-0 flex-col overflow-x-hidden overflow-y-auto border-r border-border bg-surface transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex",
} as const;

export function AppSidebar({
  sections,
  pathname,
  collapsed,
}: {
  sections: readonly NavSection[];
  pathname: string;
  collapsed: boolean;
}) {
  return (
    <aside
      id="workspace-sidebar"
      aria-label="Sidebar"
      data-collapsed={collapsed ? "true" : "false"}
      className={collapsed ? sidebarClass.collapsed : sidebarClass.expanded}
    >
      <SidebarNav
        sections={sections}
        pathname={pathname}
        collapsed={collapsed}
        idPrefix="desktop"
      />
    </aside>
  );
}
