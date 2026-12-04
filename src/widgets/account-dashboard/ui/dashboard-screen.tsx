"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth";
import { Logo } from "@/shared/ui";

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
    <main className="mx-auto w-full max-w-3xl">
      <p className="text-sm font-semibold text-brand">Account</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Hello, {user.displayName}</h1>
      <p className="mt-2 break-all text-sm text-muted">{user.email}</p>
      <Link
        href="/profile"
        prefetch={false}
        className="mt-6 inline-flex font-semibold text-link underline decoration-brand/40 underline-offset-2"
      >
        Profile
      </Link>
    </main>
  );
}
