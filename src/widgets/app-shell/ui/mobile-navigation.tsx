"use client";

import { X } from "lucide-react";
import type { AuthAccount } from "@/entities/user";
import { Button, Sheet } from "@/shared/ui";
import type { NavSection } from "../model/navigation";
import { SidebarNav } from "./sidebar-nav";

export function MobileNavigation({
  open,
  user,
  sections,
  pathname,
  onClose,
}: {
  open: boolean;
  user: AuthAccount;
  sections: readonly NavSection[];
  pathname: string;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} title="Main menu" onClose={onClose}>
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{user.displayName}</p>
          <p className="truncate text-sm text-muted">{user.email}</p>
        </div>
        <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label="Close menu" onClick={onClose}>
          <X aria-hidden="true" className="size-5" />
        </Button>
      </div>
      <div id="workspace-mobile-nav">
        <SidebarNav
          sections={sections}
          pathname={pathname}
          collapsed={false}
          idPrefix="mobile"
          onNavigate={onClose}
        />
      </div>
    </Sheet>
  );
}
