// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { videosApi, type VideoPage } from "@/features/video-upload";
import { VideoWatchScreen } from "./video-watch-screen";

const state = vi.hoisted(() => ({
  id: "account-a", listeners: new Set<() => void>(), endLocalSession: vi.fn(),
}));
vi.mock("@/features/auth", () => {
  const snapshot = () => ({ status: "authenticated", user: { id: state.id, displayName: "Ada" } });
  return {
    useAuth: snapshot, getAuthSnapshot: snapshot, endLocalSession: state.endLocalSession,
    subscribeAuth: (listener: () => void) => { state.listeners.add(listener); return () => state.listeners.delete(listener); },
  };
});
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children?: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));
vi.mock("@/features/video-playback/api/playback-api", () => ({
  requestPlayback: vi.fn(),
}));

const ready: VideoPage = {
  items: [{ videoId: "video-ready", title: "Ready clip", description: "Notes", visibility: "PRIVATE", processingStatus: "READY", failureCode: null, createdAt: "2026-12-22", byteSize: "1024" }],
  pageInfo: { page: 1, limit: 20, total: 1, totalPages: 1 },
};
const processing: VideoPage = {
  items: [{ videoId: "video-a", title: "Account A clip", description: "", visibility: "PRIVATE", processingStatus: "PROCESSING", failureCode: null, createdAt: "2026-12-22", byteSize: "1024" }],
  pageInfo: { page: 1, limit: 20, total: 1, totalPages: 1 },
};
const grant = {
  renditionUrl: "https://playback.test/rendition.mp4",
  thumbnailUrl: "https://playback.test/thumb.webp",
  posterUrl: "https://playback.test/poster.webp",
  expiresAt: new Date(Date.now() + 300_000).toISOString(),
};

beforeEach(() => { state.id = "account-a"; state.listeners.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("plays a READY video on the page and does not open a dialog", async () => {
  vi.spyOn(videosApi, "list").mockResolvedValue(ready);
  const playback = await import("@/features/video-playback");
  vi.mocked(playback.requestPlayback).mockResolvedValue(grant);
  render(<VideoWatchScreen videoId="video-ready" />);
  expect(await screen.findByRole("heading", { name: "Ready clip" })).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("link", { name: "Back to My Videos" }).getAttribute("href")).toBe("/videos");
  await waitFor(() => expect(document.querySelector("video")?.getAttribute("src")).toBe(grant.renditionUrl));
  expect(playback.requestPlayback).toHaveBeenCalledWith("video-ready", expect.any(AbortSignal));
});

it("does not request playback for a processing video", async () => {
  vi.spyOn(videosApi, "list").mockResolvedValue(processing);
  const playback = await import("@/features/video-playback");
  const request = vi.mocked(playback.requestPlayback);
  render(<VideoWatchScreen videoId="video-a" />);
  expect(await screen.findByRole("heading", { name: "Account A clip" })).toBeTruthy();
  expect(screen.getByText("This video is not ready yet")).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
  expect(document.querySelector("video")).toBeNull();
});

it("does not request playback when the video is not in the signed-in library", async () => {
  vi.spyOn(videosApi, "list").mockResolvedValue({ items: [], pageInfo: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  const playback = await import("@/features/video-playback");
  const request = vi.mocked(playback.requestPlayback);
  render(<VideoWatchScreen videoId="foreign-video" />);
  expect(await screen.findByText("Video not found or unavailable")).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
});
