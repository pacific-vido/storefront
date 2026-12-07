"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Shield, TriangleAlert, UserRound, type LucideIcon } from "lucide-react";
import { initialsFor, type GlobalRoleName } from "@/entities/user";
import { ChangePasswordForm, ProfileNameForm, useAuth } from "@/features/auth";
import { Badge } from "@/shared/ui";

const linkClass =
  "rounded-sm text-sm font-semibold text-link underline decoration-brand/40 underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2";

const cardClass = "min-w-0 rounded-2xl border border-border bg-card p-5 shadow-sm";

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
      <p role="status" className="text-sm text-muted">
        Loading your session…
      </p>
    );
  }

  if (auth.status !== "authenticated" || !auth.user) {
    return (
      <p role="status" className="text-sm text-muted">
        Redirecting to sign in…
      </p>
    );
  }

  const { user } = auth;

  return (
    <section className="@container w-full min-w-0">
      <div className="min-w-0">
        <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Profile</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted sm:text-base">
          Manage your personal information and account security.
        </p>
      </div>

      <section aria-label="Account summary" className={`${cardClass} mt-6`}>
        <div className="flex min-w-0 items-center gap-4">
          <span
            aria-hidden="true"
            className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand-soft text-base font-extrabold tracking-tight text-brand"
          >
            {initialsFor(user.displayName)}
          </span>
          <div className="min-w-0">
            <p className="break-words font-display text-xl font-bold tracking-tight">{user.displayName}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <p className="text-sm text-muted">{ROLE_LABEL[user.globalRole]}</p>
              <EmailVerificationStatus verified={user.emailVerified} />
            </div>
          </div>
        </div>
      </section>

      <div className="mt-5 grid grid-cols-1 items-start gap-5 @min-[52rem]:grid-cols-2">
        <section aria-labelledby="personal-information-heading" className={cardClass}>
          <SectionHeading
            id="personal-information-heading"
            icon={UserRound}
            title="Personal information"
            description="Update your personal account information."
          />
          <div className="mt-5">
            <ProfileNameForm user={user} />
          </div>
        </section>
        <section aria-labelledby="security-heading" className={cardClass}>
          <SectionHeading
            id="security-heading"
            icon={Shield}
            title="Security"
            description="Manage your password and keep your account secure."
          />
          <p className="mt-3 max-w-xl text-sm text-muted">
            For security reasons, you will need to sign in again after changing your password.
          </p>
          <div className="mt-5">
            <ChangePasswordForm user={user} />
          </div>
        </section>
      </div>
    </section>
  );
}

function SectionHeading({
  id,
  icon: Icon,
  title,
  description,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2">
        <Icon aria-hidden="true" className="size-4 shrink-0 text-brand" />
        <h2 id={id} className="text-base font-semibold">
          {title}
        </h2>
      </div>
      <p className="mt-1 text-sm text-muted">{description}</p>
    </div>
  );
}

function EmailVerificationStatus({ verified }: { verified: boolean }) {
  if (verified) {
    return (
      <Badge tone="brand" className="gap-1">
        <BadgeCheck aria-hidden="true" className="size-3.5 text-brand" />
        Verified
      </Badge>
    );
  }

  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1">
      <Badge tone="danger" className="gap-1">
        <TriangleAlert aria-hidden="true" className="size-3.5" />
        Unverified
      </Badge>
      <Link href="/resend-verification" prefetch={false} className={linkClass}>
        Resend verification email
      </Link>
    </span>
  );
}
