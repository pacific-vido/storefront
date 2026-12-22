import { ApiError } from "@/shared";

export function playbackMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.kind === "unauthorized") return "Your session ended. Sign in again.";
    if (error.kind === "not-found" || error.kind === "forbidden") return "This video is unavailable.";
    if (error.code === "NOT_READY" || error.status === 409) return "This video is not ready to play yet.";
    if (error.kind === "rate-limit") return "Too many playback requests. Wait a few minutes and try again.";
    if (error.status === 503) return "Playback is temporarily unavailable. Try again later.";
    if (error.kind === "validation") return "The playback request was rejected.";
    if (error.kind === "timeout" || error.kind === "network") return "Playback could not be loaded. Check your connection and retry.";
  }
  return "This video could not be played. Try again.";
}
