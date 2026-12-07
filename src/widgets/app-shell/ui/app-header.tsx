"use client";

import { ChevronLeft, ChevronRight, Menu } from "lucide-react";
import type { AuthAccount } from "@/entities/user";
import { LogoutButton } from "@/features/auth";
import { Button, Logo, SiteHeader } from "@/shared/ui";

export function AppHeader({
  user,
  collapsed,
  mobileOpen,
  onToggleCollapsed,
  onOpenMobile,
}: {
  user: AuthAccount;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapsed: () => void;
  onOpenMobile: () => void;
}) {
  return (
    <SiteHeader
      leading={
        <>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="Open menu"
            aria-expanded={mobileOpen}
            aria-controls="workspace-mobile-nav"
            onClick={onOpenMobile}
          >
            <Menu aria-hidden="true" className="size-5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden md:inline-flex"
            aria-label={collapsed ? "Show sidebar" : "Hide sidebar"}
            aria-expanded={!collapsed}
            aria-controls="workspace-sidebar"
            onClick={onToggleCollapsed}
          >
            {collapsed ? (
              <ChevronRight aria-hidden="true" className="size-5" />
            ) : (
              <ChevronLeft aria-hidden="true" className="size-5" />
            )}
          </Button>
          <Logo href="/dashboard" />
        </>
      }
    >
      <span className="hidden min-w-0 max-w-40 truncate text-sm font-semibold sm:inline">{user.displayName}</span>
      <LogoutButton />
    </SiteHeader>
  );
}
