import { ApiError } from "@/shared";

export const LAST_ACTIVE_SUPER_ADMIN = "LAST_ACTIVE_SUPER_ADMIN";
export const SUPER_ADMIN_TARGET_NOT_ELIGIBLE = "SUPER_ADMIN_TARGET_NOT_ELIGIBLE";

const LAST_ACTIVE_MESSAGE = "At least one active super administrator must remain.";
const NOT_ELIGIBLE_MESSAGE = "Only an enabled user with a verified email can become a super administrator.";

export function adminErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong. Try again.";
  if (error.code === LAST_ACTIVE_SUPER_ADMIN) return LAST_ACTIVE_MESSAGE;
  if (error.code === SUPER_ADMIN_TARGET_NOT_ELIGIBLE) return NOT_ELIGIBLE_MESSAGE;
  switch (error.kind) {
    case "validation":
      return "The request is invalid. Check the values and try again.";
    case "unauthorized":
      return "Your session has ended. Please sign in again.";
    case "forbidden":
      return "You do not have permission to manage users.";
    case "not-found":
      return "This user was not found.";
    case "conflict":
      return "The change could not be applied. Refresh and try again.";
    case "rate-limit":
      return "Too many requests. Wait a moment and try again.";
    case "network":
    case "unconfigured":
      return "We couldn't reach Pacificvido. Check your connection and try again.";
    case "timeout":
      return "The request took too long. Try again.";
    case "server":
      return "Something went wrong. Try again.";
    default: {
      const unexpected: never = error.kind;
      return unexpected;
    }
  }
}
