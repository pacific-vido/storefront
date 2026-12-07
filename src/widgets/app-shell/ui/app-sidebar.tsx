"use client";

import type { NavSection } from "../model/navigation";
import { SidebarNav } from "./sidebar-nav";

const frameClass = "hidden h-full shrink-0 md:flex";

const sidebarClass = {
  expanded:
    "flex h-full w-64 shrink-0 flex-col overflow-x-hidden overflow-y-auto border-r border-border bg-surface transition-[width] duration-200 ease-out motion-reduce:transition-none",
  collapsed:
    "flex h-full w-0 shrink-0 flex-col overflow-hidden border-r-0 bg-surface transition-[width] duration-200 ease-out motion-reduce:transition-none",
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
    <div className={frameClass}>
      <aside
        id="workspace-sidebar"
        aria-label="Sidebar"
        data-collapsed={collapsed ? "true" : "false"}
        aria-hidden={collapsed ? true : undefined}
        inert={collapsed ? true : undefined}
        className={collapsed ? sidebarClass.collapsed : sidebarClass.expanded}
      >
        <SidebarNav sections={sections} pathname={pathname} collapsed={false} idPrefix="desktop" />
      </aside>
    </div>
  );
}
