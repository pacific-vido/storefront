import { afterEach, expect, it, vi } from "vitest";
import { PlaybackSession, PLAYBACK_RENEW_BEFORE_MS } from "./playback-session";

afterEach(() => { vi.useRealTimers(); });

it("opens once, renews near expiry, and ignores a parallel stale request", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-22T12:00:00.000Z"));
  let calls = 0;
  const api = vi.fn(async () => {
    calls += 1;
    return {
      renditionUrl: `https://playback.test/r${calls}.mp4`,
      thumbnailUrl: "https://playback.test/t.webp",
      posterUrl: "https://playback.test/p.webp",
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    };
  });
  const session = new PlaybackSession("video-1", api);
  const first = session.open(new AbortController().signal);
  const second = session.open(new AbortController().signal);
  await Promise.all([first, second]);
  expect(api).toHaveBeenCalledTimes(1);
  expect(session.needsRenewal()).toBe(false);
  vi.setSystemTime(new Date(Date.now() + 300_000 - PLAYBACK_RENEW_BEFORE_MS));
  expect(session.needsRenewal()).toBe(true);
  const renewed = await session.renew(new AbortController().signal);
  expect(renewed.renditionUrl).toBe("https://playback.test/r2.mp4");
  session.clear();
  expect(session.grant).toBeNull();
});

it("stops after a bounded number of renewals", async () => {
  const api = vi.fn(async () => ({
    renditionUrl: "https://playback.test/r.mp4",
    thumbnailUrl: "https://playback.test/t.webp",
    posterUrl: "https://playback.test/p.webp",
    expiresAt: new Date(Date.now() + 1_000).toISOString(),
  }));
  const session = new PlaybackSession("video-1", api);
  await session.open(new AbortController().signal);
  await session.renew(new AbortController().signal);
  await session.renew(new AbortController().signal);
  await session.renew(new AbortController().signal);
  await expect(session.renew(new AbortController().signal)).rejects.toMatchObject({ status: 503 });
});
