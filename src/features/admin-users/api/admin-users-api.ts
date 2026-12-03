import {
  parseAdminUser,
  parseAdminUserList,
  type AdminUser,
  type AdminUserList,
  type GlobalRoleName,
  type ListUsersQuery,
  type UpdateUserRoleRequest,
  type UpdateUserStatusRequest,
} from "@/entities/user";
import { API_PATHS, ApiError, apiRequest } from "@/shared";
import { USER_SEARCH_MAX_LENGTH } from "../model/users-query";

export function buildAdminUsersPath(query: ListUsersQuery = {}): string {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  const search = query.search?.trim().slice(0, USER_SEARCH_MAX_LENGTH);
  if (search) params.set("search", search);
  if (query.role) params.set("role", query.role);
  if (query.status) params.set("status", query.status);
  if (typeof query.emailVerified === "boolean") params.set("emailVerified", query.emailVerified ? "true" : "false");
  const qs = params.toString();
  return qs.length > 0 ? `${API_PATHS.adminUsers}?${qs}` : API_PATHS.adminUsers;
}

export function adminUserPath(id: string, action?: "role" | "status"): string {
  const base = `${API_PATHS.adminUsers}/${encodeURIComponent(id)}`;
  return action ? `${base}/${action}` : base;
}

export async function listAdminUsers(query: ListUsersQuery = {}, signal?: AbortSignal): Promise<AdminUserList> {
  const result = await apiRequest(buildAdminUsersPath(query), { method: "GET", signal });
  const list = parseAdminUserList(result.body);
  if (!list) throw new ApiError("server", result.status);
  return list;
}

export async function getAdminUser(id: string, signal?: AbortSignal): Promise<AdminUser> {
  const result = await apiRequest(adminUserPath(id), { method: "GET", signal });
  const user = parseAdminUser(result.body);
  if (!user) throw new ApiError("server", result.status);
  return user;
}

export async function updateAdminUserRole(id: string, globalRole: GlobalRoleName): Promise<AdminUser> {
  const json = { globalRole } satisfies UpdateUserRoleRequest;
  const result = await apiRequest(adminUserPath(id, "role"), { method: "PATCH", json });
  const user = parseAdminUser(result.body);
  if (!user) throw new ApiError("server", result.status);
  return user;
}

export async function updateAdminUserStatus(id: string, disabled: boolean): Promise<AdminUser> {
  const json = { disabled } satisfies UpdateUserStatusRequest;
  const result = await apiRequest(adminUserPath(id, "status"), { method: "PATCH", json });
  const user = parseAdminUser(result.body);
  if (!user) throw new ApiError("server", result.status);
  return user;
}
