import { isGlobalRole, type GlobalRoleName } from "./account";

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  globalRole: GlobalRoleName;
  emailVerified: boolean;
  disabledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserList {
  items: AdminUser[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ListUsersQuery {
  page?: number;
  limit?: number;
  search?: string;
  role?: GlobalRoleName;
  status?: "active" | "disabled";
  emailVerified?: boolean;
}

export interface UpdateUserRoleRequest {
  globalRole: GlobalRoleName;
}

export interface UpdateUserStatusRequest {
  disabled: boolean;
}

export function parseAdminUser(value: unknown): AdminUser | null {
  if (!isRecord(value)) return null;
  if (!isBoundedString(value.id, 1, 64)) return null;
  if (!isBoundedString(value.email, 3, 254)) return null;
  if (!isBoundedString(value.displayName, 1, 60)) return null;
  if (!isGlobalRole(value.globalRole)) return null;
  if (typeof value.emailVerified !== "boolean") return null;
  const disabledAt = parseNullableTimestamp(value.disabledAt);
  if (disabledAt === undefined) return null;
  if (!isTimestamp(value.createdAt) || !isTimestamp(value.updatedAt)) return null;
  return {
    id: value.id,
    email: value.email,
    displayName: value.displayName,
    globalRole: value.globalRole,
    emailVerified: value.emailVerified,
    disabledAt,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

export function parseAdminUserList(value: unknown): AdminUserList | null {
  if (!isRecord(value) || !Array.isArray(value.items)) return null;
  const items: AdminUser[] = [];
  for (const item of value.items) {
    const user = parseAdminUser(item);
    if (!user) return null;
    items.push(user);
  }
  const pagination = parsePagination(value.pagination);
  if (!pagination) return null;
  return { items, pagination };
}

function parsePagination(value: unknown): AdminUserList["pagination"] | null {
  if (!isRecord(value)) return null;
  if (!isPage(value.page) || !isPage(value.limit)) return null;
  if (!isCount(value.total) || !isCount(value.totalPages)) return null;
  return {
    page: value.page,
    limit: value.limit,
    total: value.total,
    totalPages: value.totalPages,
  };
}

function parseNullableTimestamp(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (isTimestamp(value)) return value;
  return undefined;
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.length >= 10 && value.length <= 40 && !Number.isNaN(Date.parse(value));
}

function isPage(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 1_000_000;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1_000_000;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isBoundedString(value: unknown, min: number, max: number): value is string {
  return typeof value === "string" && value.length >= min && value.length <= max;
}
