"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { useState } from "react";
import { Button, Sheet } from "@/shared/ui";
import { useAuth } from "./auth-provider";

const ADMIN_NAV_ITEMS = [{ href: "/admin/users", label: "Users" }] as const;

const linkClass =
  "inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-foreground hover:bg-secondary md:min-h-10";

export function AccountMenu({ includeAccountLinks = false }: { includeAccountLinks?: boolean }) {
  const auth = useAuth();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const user = auth.status === "authenticated" ? auth.user : null;
  const showAdmin = user?.globalRole === "SUPER_ADMIN";

  if (!user || (!includeAccountLinks && !showAdmin)) return null;

  const linkProps = {
    includeAccountLinks,
    showAdmin,
    pathname,
    onNavigate: () => setOpen(false),
  };

  return (
    <div className="flex min-w-0 items-center">
      <nav aria-label="Account" className="hidden md:block">
        <AccountLinks {...linkProps} />
      </nav>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label="Open menu"
        onClick={() => setOpen(true)}
      >
        <Menu aria-hidden="true" className="size-5" />
      </Button>
      <Sheet open={open} title="Account menu" onClose={() => setOpen(false)}>
        <div className="border-b border-border px-4 py-4">
          <p className="truncate text-sm font-semibold">{user.displayName}</p>
          <p className="truncate text-sm text-muted">{user.email}</p>
        </div>
        <nav aria-label="Account" className="px-2 py-3">
          <AccountLinks {...linkProps} />
        </nav>
      </Sheet>
    </div>
  );
}

function AccountLinks({
  includeAccountLinks,
  showAdmin,
  pathname,
  onNavigate,
}: {
  includeAccountLinks: boolean;
  showAdmin: boolean;
  pathname: string;
  onNavigate: () => void;
}) {
  return (
    <div className="flex flex-col gap-1 md:flex-row md:items-center md:gap-1">
      {includeAccountLinks ? (
        <>
          <AccountLink href="/dashboard" pathname={pathname} onNavigate={onNavigate}>
            Dashboard
          </AccountLink>
          <AccountLink href="/profile" pathname={pathname} onNavigate={onNavigate}>
            Profile
          </AccountLink>
        </>
      ) : null}
      {showAdmin ? (
        <div className="mt-3 flex flex-col gap-1 md:mt-0 md:ml-1 md:flex-row md:items-center md:border-l md:border-border md:pl-2">
          <span className="px-2 text-xs font-semibold tracking-wide text-muted uppercase">Administration</span>
          {ADMIN_NAV_ITEMS.map((item) => (
            <AccountLink key={item.href} href={item.href} pathname={pathname} onNavigate={onNavigate}>
              {item.label}
            </AccountLink>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function AccountLink({
  href,
  pathname,
  onNavigate,
  children,
}: {
  href: string;
  pathname: string;
  onNavigate: () => void;
  children: string;
}) {
  const current = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={current ? "page" : undefined}
      className={linkClass}
      onClick={onNavigate}
    >
      {children}
    </Link>
  );
}
