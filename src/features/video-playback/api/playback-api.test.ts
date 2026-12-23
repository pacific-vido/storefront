import { afterEach, expect, it, vi } from "vitest";
import { setAccessToken } from "@/shared";
import { readPlaybackGrant, requestPlayback } from "./playback-api";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); setAccessToken(null); });

it("posts an empty body to the direct playback route with the access token", async () => {
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
  setAccessToken("test-token");
  const fetchMock = vi.fn<(url: URL, options: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({
    renditionUrl: "https://playback.test/rendition.mp4",
    thumbnailUrl: "https://playback.test/thumb.webp",
    posterUrl: "https://playback.test/poster.webp",
    expiresAt: "2026-12-22T12:05:00.000Z",
  }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  const grant = await requestPlayback("video-1", new AbortController().signal);
  expect(grant.renditionUrl).toBe("https://playback.test/rendition.mp4");
  expect(fetchMock.mock.calls[0]![0].pathname).toBe("/api/videos/video-1/playback");
  expect(fetchMock.mock.calls[0]![1].method).toBe("POST");
  expect(JSON.parse(String(fetchMock.mock.calls[0]![1].body))).toEqual({});
  expect(new Headers(fetchMock.mock.calls[0]![1].headers).get("Authorization")).toBe("Bearer test-token");
});

it("rejects a non-https or original playback URL", () => {
  expect(() => readPlaybackGrant({
    renditionUrl: "http://playback.test/rendition.mp4",
    thumbnailUrl: "https://playback.test/thumb.webp",
    posterUrl: "https://playback.test/poster.webp",
    expiresAt: "2026-12-22T12:05:00.000Z",
  })).toThrow(/invalid/);
  expect(() => readPlaybackGrant({
    renditionUrl: "https://playback.test/videos/x/original/y",
    thumbnailUrl: "https://playback.test/thumb.webp",
    posterUrl: "https://playback.test/poster.webp",
    expiresAt: "2026-12-22T12:05:00.000Z",
  })).toThrow(/invalid/);
});
