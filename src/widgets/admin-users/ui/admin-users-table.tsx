import { initialsFor, type AdminUser, type AdminUserList } from "@/entities/user";
import {
  ROLE_CONTENT,
  USER_PAGE_SIZES,
  accountStatusLabel,
  emailStatusLabel,
  formatAdminTimestamp,
  type UserPageSize,
} from "@/features/admin-users";
import { Badge, Button, DropdownMenu, DropdownMenuItem } from "@/shared/ui";

export function AdminUsersTable({
  list,
  busy,
  currentUserId,
  onPage,
  onLimit,
  onView,
  onChangeRole,
  onChangeStatus,
}: {
  list: AdminUserList;
  busy: boolean;
  currentUserId: string;
  onPage: (page: number) => void;
  onLimit: (limit: UserPageSize) => void;
  onView: (userId: string) => void;
  onChangeRole: (user: AdminUser) => void;
  onChangeStatus: (user: AdminUser) => void;
}) {
  const { page, limit, total, totalPages } = list.pagination;
  const start = (page - 1) * limit + 1;
  const end = start + list.items.length - 1;
  const showPageSize = total > USER_PAGE_SIZES[0];
  const showPager = totalPages > 1;

  return (
    <div className="mt-4" aria-busy={busy || undefined}>
      {busy ? (
        <p role="status" className="mb-3 text-sm text-muted">
          Updating users…
        </p>
      ) : null}
      <div className="max-w-full overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full min-w-[680px] text-left text-sm">
          <caption className="sr-only">Platform users</caption>
          <thead className="border-b border-border text-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">User</th>
              <th scope="col" className="px-3 py-3 font-medium">Role</th>
              <th scope="col" className="px-3 py-3 font-medium">Account status</th>
              <th scope="col" className="px-3 py-3 font-medium">Email verification</th>
              <th scope="col" className="px-3 py-3 font-medium">Joined</th>
              <th scope="col" className="px-3 py-3 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.items.map((user) => {
              const disabled = user.disabledAt !== null;
              return (
                <tr key={user.id} className="border-b border-border last:border-b-0">
                  <td className="px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-extrabold text-brand"
                      >
                        {initialsFor(user.displayName)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="break-words font-semibold">{user.displayName}</span>
                          {user.id === currentUserId ? <Badge tone="brand">You</Badge> : null}
                        </div>
                        <p className="break-all text-muted">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">{ROLE_CONTENT[user.globalRole].label}</td>
                  <td className="px-3 py-3">
                    <Badge tone={disabled ? "danger" : "brand"}>{accountStatusLabel(user)}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={user.emailVerified ? "neutral" : "danger"}>{emailStatusLabel(user.emailVerified)}</Badge>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">{formatAdminTimestamp(user.createdAt)}</td>
                  <td className="px-3 py-3 text-right">
                    <DropdownMenu label={`Actions for ${user.displayName}`}>
                      <DropdownMenuItem onSelect={() => onView(user.id)}>View details</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onChangeRole(user)}>Change role</DropdownMenuItem>
                      <DropdownMenuItem destructive={!disabled} onSelect={() => onChangeStatus(user)}>
                        {disabled ? "Enable account" : "Disable account"}
                      </DropdownMenuItem>
                    </DropdownMenu>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">
          Showing {start}–{end} of {total}
        </p>
        {showPageSize || showPager ? (
          <div className="flex flex-wrap items-center gap-2">
            {showPageSize ? (
              <div role="group" aria-label="Rows per page" className="flex items-center gap-1">
                {USER_PAGE_SIZES.map((size) => (
                  <Button
                    key={size}
                    type="button"
                    variant={limit === size ? "default" : "secondary"}
                    aria-pressed={limit === size}
                    onClick={() => onLimit(size)}
                  >
                    {size}
                  </Button>
                ))}
              </div>
            ) : null}
            {showPager ? (
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
                  Previous
                </Button>
                <p className="text-sm text-muted">
                  Page {page} of {totalPages}
                </p>
                <Button type="button" variant="secondary" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
                  Next
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
