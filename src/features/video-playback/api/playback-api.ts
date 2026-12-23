import { API_PATHS, apiRequest } from "@/shared";

export interface PlaybackGrant {
  renditionUrl: string;
  thumbnailUrl: string;
  posterUrl: string;
  expiresAt: string;
}

export async function requestPlayback(videoId: string, signal: AbortSignal): Promise<PlaybackGrant> {
  const result = await apiRequest(`${API_PATHS.videos}/${encodeURIComponent(videoId)}/playback`, {
    method: "POST",
    json: {},
    signal,
    timeoutMs: 20_000,
  });
  return readPlaybackGrant(result.body);
}

export function readPlaybackGrant(body: unknown): PlaybackGrant {
  if (!body || typeof body !== "object") {
    throw new Error("Playback response is invalid.");
  }
  const record = body as Record<string, unknown>;
  const renditionUrl = readHttpsUrl(record.renditionUrl);
  const thumbnailUrl = readHttpsUrl(record.thumbnailUrl);
  const posterUrl = readHttpsUrl(record.posterUrl);
  const expiresAt = typeof record.expiresAt === "string" ? record.expiresAt : "";
  if (!renditionUrl || !thumbnailUrl || !posterUrl || Number.isNaN(Date.parse(expiresAt))) {
    throw new Error("Playback response is invalid.");
  }
  if (renditionUrl.includes("/original/") || thumbnailUrl.includes("/original/") || posterUrl.includes("/original/")) {
    throw new Error("Playback response is invalid.");
  }
  return { renditionUrl, thumbnailUrl, posterUrl, expiresAt };
}

function readHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 4096) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username !== "" || url.password !== "") return null;
    return url.toString();
  } catch {
    return null;
  }
}
