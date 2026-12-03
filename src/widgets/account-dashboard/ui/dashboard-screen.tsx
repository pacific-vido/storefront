"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AccountMenu, LogoutButton, useAuth } from "@/features/auth";
import { Logo, SiteHeader } from "@/shared/ui";

export function DashboardScreen() {
  const auth = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (auth.status === "unauthenticated") router.replace("/login");
  }, [auth.status, router]);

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

  const { user } = auth;

  return (
    <div className="min-h-dvh bg-background">
      <SiteHeader leading={<Logo href="/dashboard" />} center={<AccountMenu />}>
        <span className="hidden min-w-0 max-w-40 truncate text-sm font-semibold sm:inline">{user.displayName}</span>
        <LogoutButton />
      </SiteHeader>
      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        {auth.logoutError ? (
          <p role="alert" className="mb-6 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {auth.logoutError}
          </p>
        ) : null}
        <p className="text-sm font-semibold text-brand">Account</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          Hello, {user.displayName}
        </h1>
        <p className="mt-2 break-all text-sm text-muted">{user.email}</p>
        <Link
          href="/profile"
          prefetch={false}
          className="mt-6 inline-flex font-semibold text-link underline decoration-brand/40 underline-offset-2"
        >
          Profile
        </Link>
      </main>
    </div>
  );
}
