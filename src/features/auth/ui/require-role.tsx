"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { GlobalRoleName } from "@/entities/user";
import { Logo, SiteHeader } from "@/shared/ui";
import { refreshCurrentAccount } from "../model/session-store";
import { LogoutButton } from "./logout-button";
import { useAuth } from "./auth-provider";

const linkClass = "mt-6 inline-flex font-semibold text-link underline decoration-brand/40 underline-offset-2";

export function RequireRole({
  role,
  confirm = false,
  children,
}: {
  role: GlobalRoleName;
  /** Load GET /api/auth/me again before showing children. */
  confirm?: boolean;
  children: ReactNode;
}) {
  const auth = useAuth();
  const router = useRouter();
  const userId = auth.user?.id ?? null;
  const [confirmedId, setConfirmedId] = useState<string | null>(null);

  useEffect(() => {
    if (auth.status === "unauthenticated") router.replace("/login");
  }, [auth.status, router]);

  useEffect(() => {
    if (!confirm || auth.status !== "authenticated" || !userId) return;
    let cancelled = false;
    void refreshCurrentAccount().then((account) => {
      if (cancelled) return;
      if (account && account.id === userId) setConfirmedId(account.id);
    });
    return () => {
      cancelled = true;
    };
  }, [confirm, auth.status, userId]);

  if (auth.status === "initializing") {
    return <GateLoading label="Loading your session…" />;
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

  if (confirm && confirmedId !== auth.user.id) {
    return <GateLoading label="Checking access…" />;
  }

  if (auth.user.globalRole !== role) {
    return (
      <div className="min-h-dvh bg-background">
        <SiteHeader leading={<Logo href="/dashboard" />}>
          <LogoutButton />
        </SiteHeader>
        <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Access denied</h1>
          <p className="mt-2 text-sm text-muted">You do not have access to administration.</p>
          <Link href="/dashboard" prefetch={false} className={linkClass}>
            Back to dashboard
          </Link>
        </main>
      </div>
    );
  }

  return children;
}

function GateLoading({ label }: { label: string }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4">
      <Logo />
      <p role="status" className="mt-6 text-sm text-muted">
        {label}
      </p>
    </main>
  );
}
