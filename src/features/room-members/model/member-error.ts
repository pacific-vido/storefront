import { ApiError } from "@/shared";

const KNOWN_MESSAGES: Record<string, string> = {
  "The room owner cannot be invited.": "The room owner cannot be invited.",
  "This person is already a member of the room.": "This person is already a member of this room.",
  "An active invitation already exists for this email.": "An active invitation already exists for this email.",
  "Invitation email could not be sent.": "The invitation email could not be sent, so the invitation was not created.",
  "Too many invitation requests. Please try again later.": "Too many invitation requests. Please try again later.",
  "The room owner role cannot be changed.": "The room owner role cannot be changed.",
  "The room owner cannot be removed.": "The room owner cannot be removed.",
  "The room owner cannot leave the room.": "The room owner cannot leave the room.",
  "Room member not found.": "This member is no longer in the room.",
  "Invitation not found.": "This invitation is no longer active.",
  "Room not found.": "Room not found or unavailable.",
  "Invitation is invalid or has expired.": "This invitation is invalid or has expired.",
};

const EMAIL_FAILED = "The invitation email could not be sent, so the invitation was not created.";

export function memberErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong. Try again.";
  if (error.status === 503) return EMAIL_FAILED;
  const known = error.serverMessage ? KNOWN_MESSAGES[error.serverMessage] : undefined;
  if (known) return known;
  switch (error.kind) {
    case "validation":
      return "Check the details and try again.";
    case "unauthorized":
      return "Your session has ended. Please sign in again.";
    case "forbidden":
      return "You do not have permission to perform this action.";
    case "not-found":
      return "That item is no longer available.";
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
