"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { initialsFor, type GlobalRoleName } from "@/entities/user";
import { AccountMenu, ChangePasswordForm, LogoutButton, ProfileNameForm, useAuth } from "@/features/auth";
import { Logo, SiteHeader } from "@/shared/ui";

const linkClass = "text-sm font-semibold text-link underline decoration-brand/40 underline-offset-2";

const ROLE_LABEL: Record<GlobalRoleName, string> = {
  USER: "Member",
  MODERATOR: "Moderator",
  SUPER_ADMIN: "Administrator",
};

export function ProfileScreen() {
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
        <Link href="/dashboard" prefetch={false} className={linkClass}>
          Back to dashboard
        </Link>
        <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Profile</h1>
        <div className="mt-8 space-y-6">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold">Profile information</h2>
            <div className="mt-5 flex items-center gap-4">
              <span
                aria-hidden="true"
                className="flex size-16 shrink-0 items-center justify-center rounded-full bg-brand-soft text-lg font-extrabold tracking-tight text-brand"
              >
                {initialsFor(user.displayName)}
              </span>
              <div className="min-w-0">
                <p className="break-words font-display text-2xl font-extrabold tracking-tight">{user.displayName}</p>
                <p className="mt-1 text-sm text-muted">Shown on your account</p>
              </div>
            </div>
            <dl className="mt-6 grid gap-5 sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-sm font-medium">Email</dt>
                <dd className="mt-1 break-all text-sm">{user.email}</dd>
                <p className="mt-1 text-sm text-muted">Email cannot be changed.</p>
              </div>
              <div>
                <dt className="text-sm font-medium">Role</dt>
                <dd className="mt-1 text-sm text-muted">{ROLE_LABEL[user.globalRole]}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium">Email status</dt>
                <dd className="mt-1 text-sm">
                  {user.emailVerified ? (
                    "Email verified"
                  ) : (
                    <>
                      Email not verified.{" "}
                      <Link href="/resend-verification" prefetch={false} className={linkClass}>
                        Resend verification email
                      </Link>
                    </>
                  )}
                </dd>
              </div>
            </dl>
          </section>
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold">Edit profile</h2>
            <div className="mt-5">
              <ProfileNameForm user={user} />
            </div>
          </section>
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold">Security</h2>
            <div className="mt-5">
              <ChangePasswordForm user={user} />
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
