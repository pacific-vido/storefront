const GLOBAL_ROLES = ["USER", "MODERATOR", "SUPER_ADMIN"] as const;

export type GlobalRoleName = (typeof GLOBAL_ROLES)[number];

/** Same role set as `GlobalRoleName`. Kept as one type so modules do not redefine it. */
export type GlobalRole = GlobalRoleName;

export function isGlobalRole(value: unknown): value is GlobalRoleName {
  return typeof value === "string" && GLOBAL_ROLES.some((role) => role === value);
}

/** Account returned by login, refresh, and GET /api/auth/me. */
export interface AuthAccount {
  id: string;
  email: string;
  displayName: string;
  globalRole: GlobalRoleName;
  emailVerified: boolean;
}

export function parseAuthAccount(value: unknown): AuthAccount | null {
  if (!isRecord(value)) return null;
  if (!isBoundedString(value.id, 1, 64)) return null;
  if (!isBoundedString(value.email, 3, 254)) return null;
  if (!isBoundedString(value.displayName, 1, 60)) return null;
  if (typeof value.emailVerified !== "boolean") return null;
  if (!isGlobalRole(value.globalRole)) return null;
  return {
    id: value.id,
    email: value.email,
    displayName: value.displayName,
    globalRole: value.globalRole,
    emailVerified: value.emailVerified,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isBoundedString(value: unknown, min: number, max: number): value is string {
  return typeof value === "string" && value.length >= min && value.length <= max;
}

