import type { GlobalRoleName, ListUsersQuery } from "@/entities/user";

export const USER_PAGE_SIZES = [20, 50, 100] as const;
export type UserPageSize = (typeof USER_PAGE_SIZES)[number];
export const USER_SEARCH_MAX_LENGTH = 100;
export const USER_SEARCH_DEBOUNCE_MS = 350;

export interface UsersTableQuery {
  page: number;
  limit: UserPageSize;
  search: string;
  role: GlobalRoleName | "";
  status: "" | "active" | "disabled";
  emailVerified: "" | "true" | "false";
}

export function toListQuery(query: UsersTableQuery): ListUsersQuery {
  return {
    page: query.page,
    limit: query.limit,
    ...(query.search ? { search: query.search } : {}),
    ...(query.role ? { role: query.role } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.emailVerified === "" ? {} : { emailVerified: query.emailVerified === "true" }),
  };
}

export function hasTableCriteria(query: UsersTableQuery): boolean {
  return query.search !== "" || query.role !== "" || query.status !== "" || query.emailVerified !== "";
}
