import { ApiError } from "@/shared";

export const REGISTRATION_SUCCESS = "Check your email for a verification link.";

export const LOGIN_INVALID = "Email or password is incorrect.";

export const LOGIN_UNVERIFIED = "Please verify your email before signing in.";

export const VERIFY_SUCCESS = "Email verified successfully.";

export const VERIFY_INVALID = "Verification link is invalid or has expired.";

export const VERIFY_MISSING = "Open the verification link from your email.";

export const VERIFY_MALFORMED = "This verification link is not valid.";

export const VERIFY_UNCERTAIN =
  "We couldn't confirm verification. If your email is already verified, sign in. Otherwise request a new verification email.";

export const RESEND_SUCCESS = "If the account requires verification, an email will be sent.";

export const FORGOT_SUCCESS = "If an eligible account exists, password reset instructions will be sent.";

export const RESET_SUCCESS = "Password reset successfully. Please sign in again.";

export const RESET_INVALID = "Password reset link is invalid or has expired.";

export const RESET_MISSING = "Open the password reset link from your email.";

export const RESET_MALFORMED = "This password reset link is not valid.";

export const RESET_UNCERTAIN =
  "We couldn't confirm the password change. If you set a new password, sign in with it. Otherwise request a new reset link.";

export const RESET_PASSWORD_REJECTED = "Choose a password that is 12–128 characters and different from your email.";

export function emailCooldownMessage(seconds: number): string {
  const unit = seconds === 1 ? "second" : "seconds";
  return `You can request another email in ${seconds} ${unit}.`;
}

export const NETWORK_ERROR = "We couldn't reach Pacificvido. Check your connection and try again.";

export const TIMEOUT_ERROR = "The request took too long. Try again.";

export const RATE_LIMIT_ERROR = "Too many attempts. Wait a moment and try again.";

export const VALIDATION_ERROR = "Check the fields and try again.";

export const GENERIC_ERROR = "Something went wrong. Try again.";

export const LOGOUT_UNCONFIRMED =
  "We couldn't confirm sign-out with the server. Your session may still be active.";

export const PROFILE_SAVED = "Display name saved.";

export const PASSWORD_UPDATED = "Password updated. Please sign in again.";

export const SESSION_ENDED = "Your session has ended. Please sign in again.";

export const PASSWORD_CHANGE_CONFLICT = "Password could not be changed. Please sign in again.";

export const PASSWORD_CHANGE_UNCERTAIN =
  "We couldn't confirm whether the password changed. Sign in with the new password if it was saved, or reset it from Forgot password.";

export type LoginNotice = "password-updated" | "session-ended" | "password-uncertain" | "password-conflict";

export type PasswordChangeRecovery = "password-conflict" | "password-uncertain";

export type PasswordChangeFailure =
  | { kind: "session" }
  | { kind: "field"; field: "currentPassword" | "newPassword"; message: string }
  | { kind: "form"; message: string; recovery: PasswordChangeRecovery | null };

export function loginNoticeCopy(notice: LoginNotice | null): { tone: "success" | "alert"; text: string } | null {
  if (notice === "password-updated") return { tone: "success", text: PASSWORD_UPDATED };
  if (notice === "session-ended") return { tone: "alert", text: SESSION_ENDED };
  if (notice === "password-uncertain") return { tone: "alert", text: PASSWORD_CHANGE_UNCERTAIN };
  if (notice === "password-conflict") return { tone: "alert", text: PASSWORD_CHANGE_CONFLICT };
  return null;
}

export function describePasswordChangeFailure(error: unknown): PasswordChangeFailure {
  if (!(error instanceof ApiError)) return { kind: "form", message: GENERIC_ERROR, recovery: null };
  if (error.kind === "unauthorized") return { kind: "session" };
  if (error.kind === "validation") {
    if (error.serverMessage === "Current password is incorrect.") {
      return { kind: "field", field: "currentPassword", message: "Current password is incorrect." };
    }
    if (error.serverMessage === "New password must be different from the current password.") {
      return {
        kind: "field",
        field: "newPassword",
        message: "New password must be different from the current password.",
      };
    }
    if (error.serverMessage === "password is invalid") {
      return {
        kind: "field",
        field: "newPassword",
        message: "Choose a password that is 12–128 characters and different from your email.",
      };
    }
    return { kind: "form", message: VALIDATION_ERROR, recovery: null };
  }
  if (error.kind === "conflict") {
    return { kind: "form", message: PASSWORD_CHANGE_CONFLICT, recovery: "password-conflict" };
  }
  if (error.kind === "network" || error.kind === "timeout") {
    return { kind: "form", message: PASSWORD_CHANGE_UNCERTAIN, recovery: "password-uncertain" };
  }
  if (error.kind === "rate-limit") return { kind: "form", message: RATE_LIMIT_ERROR, recovery: null };
  return { kind: "form", message: GENERIC_ERROR, recovery: null };
}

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
