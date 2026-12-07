"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/features/auth";
import { Logo, notify } from "@/shared/ui";
import { visibleNavigation } from "../model/navigation";
import {
  getServerSidebarCollapsed,
  getSidebarCollapsed,
  setSidebarCollapsed,
  subscribeSidebarCollapsed,
} from "../model/sidebar-preference";
import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";
import { MobileNavigation } from "./mobile-navigation";

export function AppShell({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    getSidebarCollapsed,
    getServerSidebarCollapsed,
  );
  const [menu, setMenu] = useState({ open: false, pathname });
  const mobileOpen = menu.open && menu.pathname === pathname;
  const logoutToast = useRef<string | null>(null);

  useEffect(() => {
    if (auth.status === "unauthenticated") router.replace("/login");
  }, [auth.status, router]);

  useEffect(() => {
    if (!auth.logoutError) {
      logoutToast.current = null;
      return;
    }
    if (logoutToast.current === auth.logoutError) return;
    logoutToast.current = auth.logoutError;
    notify(auth.logoutError, "alert");
  }, [auth.logoutError]);

  if (auth.status === "initializing") {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4">
        <Logo />
        <p role="status" className="mt-6 text-sm text-muted">
          Loading your session…
        </p>
      </main>
    );
  }

  if (auth.status !== "authenticated" || !auth.user) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4">
        <p role="status" className="text-sm text-muted">
          Redirecting to sign in…
        </p>
      </main>
    );
  }

  const sections = visibleNavigation(auth.user.globalRole);

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <div className="shrink-0">
        <AppHeader
          user={auth.user}
          collapsed={collapsed}
          mobileOpen={mobileOpen}
          onToggleCollapsed={() => setSidebarCollapsed(!collapsed)}
          onOpenMobile={() => setMenu({ open: true, pathname })}
        />
      </div>
      <div className="flex min-h-0 min-w-0 flex-1">
        <AppSidebar sections={sections} pathname={pathname} collapsed={collapsed} />
        <div id="content" tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="min-w-0 w-full px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
        </div>
      </div>
      <MobileNavigation
        open={mobileOpen}
        user={auth.user}
        sections={sections}
        pathname={pathname}
        onClose={() => setMenu({ open: false, pathname })}
      />
    </div>
  );
}
