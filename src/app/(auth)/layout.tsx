import type { ReactNode } from "react";
import { Logo, ThemeToggle } from "@/shared/ui";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <div className="h-1 bg-brand" />
      <header className="mx-auto flex w-full max-w-lg items-center justify-between px-4 py-4 sm:px-6">
        <Logo href="/login" />
        <ThemeToggle />
      </header>
      <main className="mx-auto w-full max-w-lg px-4 pb-16 sm:px-6">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8">{children}</div>
      </main>
    </div>
  );
}
