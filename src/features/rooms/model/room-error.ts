import { ApiError } from "@/shared";

export function roomErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong. Try again.";
  switch (error.kind) {
    case "validation":
      return "The room details are invalid. Check the values and try again.";
    case "unauthorized":
      return "Your session has ended. Please sign in again.";
    case "forbidden":
      return "You do not have permission to perform this action.";
    case "not-found":
      return "Room not found or unavailable.";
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
