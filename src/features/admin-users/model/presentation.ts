import type { AdminUser, GlobalRoleName } from "@/entities/user";

export const ROLE_CONTENT: Record<GlobalRoleName, { label: string; description: string }> = {
  USER: {
    label: "User",
    description: "Uses the regular account. Cannot open administration.",
  },
  MODERATOR: {
    label: "Moderator",
    description: "Uses the regular account. Cannot manage users. Moderation tools are not available yet.",
  },
  SUPER_ADMIN: {
    label: "Super Admin",
    description: "Can view users, change global roles, and disable or enable accounts.",
  },
};

export const GLOBAL_ROLE_ORDER: readonly GlobalRoleName[] = ["USER", "MODERATOR", "SUPER_ADMIN"];

export function accountStatusLabel(user: Pick<AdminUser, "disabledAt">): "Active" | "Disabled" {
  return user.disabledAt === null ? "Active" : "Disabled";
}

export function emailStatusLabel(emailVerified: boolean): "Verified" | "Not verified" {
  return emailVerified ? "Verified" : "Not verified";
}

/** UI hint only. The server still decides whether a promotion is allowed. */
export function canOfferSuperAdmin(user: Pick<AdminUser, "disabledAt" | "emailVerified">): boolean {
  return user.disabledAt === null && user.emailVerified;
}

export function formatAdminTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date);
}
