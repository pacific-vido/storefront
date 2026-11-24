import { ApiError } from "@/shared";

export const REGISTRATION_SUCCESS = "Check your email for a verification link.";

export const LOGIN_INVALID = "Email or password is incorrect.";

export const LOGIN_UNVERIFIED = "Confirm your email before signing in.";

export const NETWORK_ERROR = "We couldn't reach Pacificvido. Check your connection and try again.";

export const TIMEOUT_ERROR = "The request took too long. Try again.";

export const RATE_LIMIT_ERROR = "Too many attempts. Wait a moment and try again.";

export const VALIDATION_ERROR = "Check the fields and try again.";

export const GENERIC_ERROR = "Something went wrong. Try again.";

export const LOGOUT_UNCONFIRMED =
  "We couldn't confirm sign-out with the server. Your session may still be active.";

export function messageForApiError(error: unknown): string {
  if (!(error instanceof ApiError)) return GENERIC_ERROR;
  switch (error.kind) {
    case "unconfigured":
    case "network":
      return NETWORK_ERROR;
    case "timeout":
      return TIMEOUT_ERROR;
    case "rate-limit":
      return RATE_LIMIT_ERROR;
    case "validation":
      return VALIDATION_ERROR;
    default:
      return GENERIC_ERROR;
  }
}
