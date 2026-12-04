"use client";

import Link from "next/link";
import { isNavItemActive, type NavSection } from "../model/navigation";

const navClass = {
  expanded: "flex flex-col px-3 py-3",
  collapsed: "flex flex-col px-2 py-3",
} as const;

const headingClass = {
  expanded: "px-3 pt-2 pb-1 text-[11px] font-semibold tracking-[0.14em] text-muted uppercase",
  collapsed: "sr-only text-[11px] font-semibold tracking-[0.14em] text-muted uppercase",
} as const;

const linkClass = {
  "expanded-current":
    "relative flex min-h-10 items-center gap-3 rounded-lg bg-brand-soft px-3 text-sm font-semibold text-foreground",
  "expanded-idle":
    "relative flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm text-foreground hover:bg-secondary",
  "collapsed-current":
    "relative flex min-h-10 items-center justify-center rounded-lg bg-brand-soft px-0 text-sm font-semibold text-foreground",
  "collapsed-idle":
    "relative flex min-h-10 items-center justify-center rounded-lg px-0 text-sm text-foreground hover:bg-secondary",
} as const;

const iconClass = {
  current: "size-[18px] shrink-0 text-brand",
  idle: "size-[18px] shrink-0 text-muted",
} as const;

const labelClass = {
  expanded: "truncate",
  collapsed: "sr-only",
} as const;

export function SidebarNav({
  sections,
  pathname,
  collapsed,
  idPrefix,
  onNavigate,
}: {
  sections: readonly NavSection[];
  pathname: string;
  collapsed: boolean;
  idPrefix: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Main" className={collapsed ? navClass.collapsed : navClass.expanded}>
      {sections.map((section, index) => {
        const headingId = `${idPrefix}-${section.id}`;
        return (
          <div key={section.id} className={index === 0 ? "" : "mt-4"}>
            <p id={headingId} className={collapsed ? headingClass.collapsed : headingClass.expanded}>
              {section.label}
            </p>
            <ul aria-labelledby={headingId} className="grid gap-1">
              {section.items.map((item) => {
                const current = isNavItemActive(pathname, item.href);
                const Icon = item.icon;
                const state = current ? "current" : "idle";
                const layout = collapsed ? "collapsed" : "expanded";
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      title={collapsed ? item.label : undefined}
                      aria-current={current ? "page" : undefined}
                      onClick={onNavigate}
                      className={linkClass[`${layout}-${state}`]}
                    >
                      {current ? (
                        <span
                          aria-hidden="true"
                          className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-full bg-brand"
                        />
                      ) : null}
                      <Icon aria-hidden="true" className={iconClass[state]} strokeWidth={1.75} />
                      <span className={labelClass[layout]}>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
