import type { GlobalRoleName } from "@/entities/user";
import { USER_SEARCH_MAX_LENGTH, type UsersTableQuery } from "@/features/admin-users";
import { Button, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui";

export function AdminUsersFilters({
  searchInput,
  query,
  onSearchInput,
  onRole,
  onStatus,
  onEmailVerified,
  onReset,
}: {
  searchInput: string;
  query: UsersTableQuery;
  onSearchInput: (value: string) => void;
  onRole: (role: UsersTableQuery["role"]) => void;
  onStatus: (status: UsersTableQuery["status"]) => void;
  onEmailVerified: (value: UsersTableQuery["emailVerified"]) => void;
  onReset: () => void;
}) {
  return (
    <div className="mt-6 grid gap-3 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto] md:items-end">
      <div className="min-w-0">
        <Label htmlFor="user-search">Search users</Label>
        <div className="relative mt-1">
          <Input
            id="user-search"
            type="search"
            value={searchInput}
            maxLength={USER_SEARCH_MAX_LENGTH}
            autoComplete="off"
            className={searchInput ? "pr-16" : undefined}
            placeholder="Email or name"
            onChange={(event) => onSearchInput(event.target.value.slice(0, USER_SEARCH_MAX_LENGTH))}
          />
          {searchInput ? (
            <button
              type="button"
              aria-label="Clear search"
              className="absolute top-1/2 right-2 inline-flex min-h-8 -translate-y-1/2 items-center rounded-md px-2 text-sm font-semibold text-muted"
              onClick={() => onSearchInput("")}
            >
              Clear
            </button>
          ) : null}
        </div>
      </div>
      <FilterSelect
        id="user-role-filter"
        label="Role"
        value={query.role || "all"}
        onChange={(value) => onRole(value === "all" ? "" : (value as GlobalRoleName))}
        options={[
          ["all", "All roles"],
          ["USER", "User"],
          ["MODERATOR", "Moderator"],
          ["SUPER_ADMIN", "Super Admin"],
        ]}
      />
      <FilterSelect
        id="user-status-filter"
        label="Status"
        value={query.status || "all"}
        onChange={(value) => onStatus(value === "all" ? "" : (value as UsersTableQuery["status"]))}
        options={[
          ["all", "All statuses"],
          ["active", "Active"],
          ["disabled", "Disabled"],
        ]}
      />
      <FilterSelect
        id="user-email-filter"
        label="Email verification"
        value={query.emailVerified || "all"}
        onChange={(value) => onEmailVerified(value === "all" ? "" : (value as UsersTableQuery["emailVerified"]))}
        options={[
          ["all", "All users"],
          ["true", "Email verified"],
          ["false", "Email not verified"],
        ]}
      />
      <Button type="button" variant="secondary" onClick={onReset}>
        Reset filters
      </Button>
    </div>
  );
}

function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<[string, string]>;
}) {
  return (
    <div className="min-w-0">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="mt-1">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([optionValue, optionLabel]) => (
            <SelectItem key={optionValue} value={optionValue}>
              {optionLabel}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
