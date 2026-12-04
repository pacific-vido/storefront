"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { RequireRole, useAuth } from "@/features/auth";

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
  if (!auth.user) return null;
  return (
    <div key={auth.user.id} className="min-w-0">
      {children}
    </div>
  );
}
