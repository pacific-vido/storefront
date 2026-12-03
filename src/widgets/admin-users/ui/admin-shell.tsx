"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AccountMenu, LogoutButton, RequireRole, useAuth } from "@/features/auth";
import { Logo, SiteHeader } from "@/shared/ui";

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <RequireRole role="SUPER_ADMIN" confirm>
      <AdminFrame>{children}</AdminFrame>
    </RequireRole>
  );
}

export function AdminIndexRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/admin/users");
  }, [router]);

  return (
    <p role="status" className="text-sm text-muted">
      Opening user management…
    </p>
  );
}

function AdminFrame({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const user = auth.user;
  if (!user) return null;

  return (
    <div className="min-h-dvh bg-background">
      <SiteHeader leading={<Logo href="/dashboard" />} center={<AccountMenu includeAccountLinks />}>
        <span className="hidden min-w-0 max-w-40 truncate text-sm font-semibold sm:inline">{user.displayName}</span>
        <LogoutButton />
      </SiteHeader>
      <div key={user.id} className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </div>
    </div>
  );
}
