import { Button, Skeleton } from "@/shared/ui";

export type CountState = { status: "loading" } | { status: "ready"; total: number } | { status: "unavailable" };

export function loadingCounts(): { total: CountState; active: CountState; disabled: CountState } {
  return {
    total: { status: "loading" },
    active: { status: "loading" },
    disabled: { status: "loading" },
  };
}

export function AdminUsersStats({
  total,
  active,
  disabled,
  onRetry,
}: {
  total: CountState;
  active: CountState;
  disabled: CountState;
  onRetry: () => void;
}) {
  const unavailable = total.status === "unavailable" || active.status === "unavailable" || disabled.status === "unavailable";
  return (
    <section aria-label="User counts" className="mt-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <CountCard label="Total users" state={total} />
        <CountCard label="Active users" state={active} />
        <CountCard label="Disabled users" state={disabled} />
      </div>
      {unavailable ? (
        <Button type="button" variant="secondary" className="mt-3" onClick={onRetry}>
          Retry user counts
        </Button>
      ) : null}
    </section>
  );
}

function CountCard({ label, state }: { label: string; state: CountState }) {
  return (
    <article aria-label={label} aria-busy={state.status === "loading" || undefined} className="rounded-2xl border border-border bg-card px-4 py-3 shadow-sm">
      <h2 className="text-sm font-medium text-muted">{label}</h2>
      {state.status === "loading" ? <Skeleton className="mt-2 h-8 w-16" /> : null}
      {state.status === "ready" ? <p className="mt-1 font-display text-2xl font-extrabold">{state.total}</p> : null}
      {state.status === "unavailable" ? <p className="mt-2 text-sm font-semibold">Unavailable</p> : null}
    </article>
  );
}
