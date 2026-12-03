"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminUser, AdminUserList } from "@/entities/user";
import {
  ChangeUserRoleDialog,
  ChangeUserStatusDialog,
  UserDetailsDialog,
  adminErrorMessage,
  USER_SEARCH_DEBOUNCE_MS,
  USER_SEARCH_MAX_LENGTH,
  hasTableCriteria,
  listAdminUsers,
  toListQuery,
  type UsersTableQuery,
} from "@/features/admin-users";
import { endLocalSession, getAuthSnapshot, refreshCurrentAccount, useAuth } from "@/features/auth";
import { ApiError } from "@/shared";
import { Button, Skeleton, StatusPanel } from "@/shared/ui";
import { AdminUsersFilters } from "./admin-users-filters";
import { AdminUsersStats, loadingCounts, type CountState } from "./admin-users-stats";
import { AdminUsersTable } from "./admin-users-table";

const initialQuery: UsersTableQuery = {
  page: 1,
  limit: 20,
  search: "",
  role: "",
  status: "",
  emailVerified: "",
};

type Phase = "loading" | "ready" | "error";
type DialogState =
  | { type: "details"; userId: string }
  | { type: "role"; user: AdminUser }
  | { type: "status"; user: AdminUser }
  | null;

export function AdminUsersScreen() {
  const auth = useAuth();
  const router = useRouter();
  const currentUserId = auth.user?.id ?? "";
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState<UsersTableQuery>(initialQuery);
  const [reload, setReload] = useState(0);
  const [statsReload, setStatsReload] = useState(0);
  const [phase, setPhase] = useState<Phase>("loading");
  const [list, setList] = useState<AdminUserList | null>(null);
  const [tableError, setTableError] = useState<string | null>(null);
  const [stats, setStats] = useState(loadingCounts);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const searchRef = useRef("");
  const listSeq = useRef(0);
  const statsSeq = useRef(0);
  const recoveryRef = useRef<Promise<void> | null>(null);
  const replaceRef = useRef(router.replace);
  useEffect(() => {
    replaceRef.current = router.replace;
  }, [router]);
  const handleFailure = useCallback(async (error: unknown) => {
    if (!(error instanceof ApiError)) return;
    if (error.kind === "unauthorized") {
      endLocalSession("session-ended");
      replaceRef.current("/login");
      return;
    }
    if (error.kind !== "forbidden") return;
    if (!recoveryRef.current) {
      recoveryRef.current = refreshCurrentAccount()
        .then(() => undefined)
        .finally(() => {
          recoveryRef.current = null;
        });
    }
    await recoveryRef.current;
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = searchInput.trim().slice(0, USER_SEARCH_MAX_LENGTH);
      if (searchRef.current === next) return;
      searchRef.current = next;
      setTableError(null);
      setPhase("loading");
      setQuery((current) => ({ ...current, search: next, page: 1 }));
    }, USER_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const seq = ++listSeq.current;
    const controller = new AbortController();
    const requested = query;
    void (async () => {
      try {
        const next = await listAdminUsers(toListQuery(requested), controller.signal);
        if (seq !== listSeq.current) return;
        if (next.pagination.totalPages > 0 && requested.page > next.pagination.totalPages) {
          setQuery((current) =>
            current.page === next.pagination.totalPages ? current : { ...current, page: next.pagination.totalPages },
          );
          return;
        }
        setList(next);
        setPhase("ready");
        setTableError(null);
      } catch (error) {
        if (seq !== listSeq.current || controller.signal.aborted) return;
        await handleFailure(error);
        if (seq !== listSeq.current) return;
        const snapshot = getAuthSnapshot();
        if (snapshot.status !== "authenticated" || snapshot.user?.globalRole !== "SUPER_ADMIN") return;
        setList(null);
        setPhase("error");
        setTableError(adminErrorMessage(error));
      }
    })();
    return () => {
      controller.abort();
      listSeq.current += 1;
    };
  }, [query, reload, handleFailure]);

  useEffect(() => {
    const seq = ++statsSeq.current;
    const controller = new AbortController();
    void (async () => {
      try {
        const [total, active, disabled] = await Promise.all([
          listAdminUsers({ page: 1, limit: 1 }, controller.signal),
          listAdminUsers({ page: 1, limit: 1, status: "active" }, controller.signal),
          listAdminUsers({ page: 1, limit: 1, status: "disabled" }, controller.signal),
        ]);
        if (seq !== statsSeq.current) return;
        setStats({
          total: readyCount(total.pagination.total),
          active: readyCount(active.pagination.total),
          disabled: readyCount(disabled.pagination.total),
        });
      } catch (error) {
        if (seq !== statsSeq.current || controller.signal.aborted) return;
        await handleFailure(error);
        if (seq !== statsSeq.current) return;
        const snapshot = getAuthSnapshot();
        if (snapshot.status !== "authenticated" || snapshot.user?.globalRole !== "SUPER_ADMIN") return;
        setStats({
          total: { status: "unavailable" },
          active: { status: "unavailable" },
          disabled: { status: "unavailable" },
        });
      }
    })();
    return () => {
      controller.abort();
      statsSeq.current += 1;
    };
  }, [statsReload, handleFailure]);

  function beginListLoad() {
    setTableError(null);
    setPhase("loading");
    setReload((value) => value + 1);
  }

  function reloadStats() {
    setStats(loadingCounts());
    setStatsReload((value) => value + 1);
  }

  function changeQuery(patch: Partial<UsersTableQuery>) {
    setTableError(null);
    setPhase("loading");
    setQuery((current) => ({ ...current, ...patch }));
  }

  function resetFilters() {
    searchRef.current = "";
    setSearchInput("");
    setNotice(null);
    changeQuery({ page: 1, search: "", role: "", status: "", emailVerified: "" });
  }

  function onRoleUpdated(updated: AdminUser) {
    setDialog(null);
    setNotice("Role updated.");
    if (updated.id === currentUserId && updated.globalRole !== "SUPER_ADMIN") {
      void refreshCurrentAccount();
      return;
    }
    beginListLoad();
  }

  function onStatusUpdated(updated: AdminUser) {
    if (updated.id === currentUserId && updated.disabledAt !== null) {
      endLocalSession("session-ended");
      replaceRef.current("/login");
      return;
    }
    setDialog(null);
    setNotice(updated.disabledAt ? "Account disabled." : "Account enabled.");
    beginListLoad();
    reloadStats();
  }

  const criteria = hasTableCriteria(query);

  return (
    <section>
      <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">User management</h1>
      <p className="mt-2 text-sm text-muted">Manage platform users, roles and account access.</p>
      <div aria-live="polite">
        {notice ? (
          <p role="status" className="mt-4 rounded-xl border border-border bg-card px-3 py-2 text-sm">
            {notice}
          </p>
        ) : null}
      </div>
      <AdminUsersStats total={stats.total} active={stats.active} disabled={stats.disabled} onRetry={reloadStats} />
      <AdminUsersFilters
        searchInput={searchInput}
        query={query}
        onSearchInput={(value) => setSearchInput(value.slice(0, USER_SEARCH_MAX_LENGTH))}
        onRole={(role) => changeQuery({ role, page: 1 })}
        onStatus={(status) => changeQuery({ status, page: 1 })}
        onEmailVerified={(emailVerified) => changeQuery({ emailVerified, page: 1 })}
        onReset={resetFilters}
      />
      <div className="mt-6">
        {phase === "loading" && (!list || list.items.length === 0) ? <TableSkeleton /> : null}
        {phase === "error" && !list ? (
          <StatusPanel
            title="Users could not be loaded"
            body={tableError ?? "Something went wrong. Try again."}
            action={
              <Button type="button" onClick={beginListLoad}>
                Retry
              </Button>
            }
          />
        ) : null}
        {list && list.items.length === 0 && phase !== "loading" ? (
          criteria ? (
            <StatusPanel
              title="No users found"
              body="Try a different search or reset the filters."
              action={
                <Button type="button" variant="secondary" onClick={resetFilters}>
                  Reset filters
                </Button>
              }
            />
          ) : (
            <StatusPanel title="No users yet" body="Users will appear here after they register." />
          )
        ) : null}
        {list && list.items.length > 0 ? (
          <AdminUsersTable
            list={list}
            busy={phase === "loading"}
            currentUserId={currentUserId}
            onPage={(page) => changeQuery({ page })}
            onLimit={(limit) => changeQuery({ limit, page: 1 })}
            onView={(userId) => setDialog({ type: "details", userId })}
            onChangeRole={(user) => setDialog({ type: "role", user })}
            onChangeStatus={(user) => setDialog({ type: "status", user })}
          />
        ) : null}
      </div>
      {dialog?.type === "details" ? (
        <UserDetailsDialog
          key={dialog.userId}
          userId={dialog.userId}
          onClose={() => setDialog(null)}
          onFailure={handleFailure}
        />
      ) : null}
      {dialog?.type === "role" ? (
        <ChangeUserRoleDialog
          user={dialog.user}
          currentUserId={currentUserId}
          onClose={() => setDialog(null)}
          onUpdated={onRoleUpdated}
          onFailure={handleFailure}
        />
      ) : null}
      {dialog?.type === "status" ? (
        <ChangeUserStatusDialog
          user={dialog.user}
          currentUserId={currentUserId}
          onClose={() => setDialog(null)}
          onUpdated={onStatusUpdated}
          onFailure={handleFailure}
        />
      ) : null}
    </section>
  );
}

function readyCount(total: number): CountState {
  return { status: "ready", total };
}

function TableSkeleton() {
  return (
    <div role="status" aria-label="Loading users" className="space-y-3">
      <p className="text-sm text-muted">Loading users…</p>
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}
