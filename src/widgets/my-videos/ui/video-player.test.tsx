// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { requestPlayback } from "@/features/video-playback";
import { VideoPlayer } from "./video-player";

const state = vi.hoisted(() => ({
  id: "account-a", listeners: new Set<() => void>(), endLocalSession: vi.fn(),
}));
vi.mock("@/features/auth", () => {
  const snapshot = () => ({ status: "authenticated", user: { id: state.id } });
  return {
    useAuth: snapshot, getAuthSnapshot: snapshot, endLocalSession: state.endLocalSession,
    subscribeAuth: (listener: () => void) => { state.listeners.add(listener); return () => state.listeners.delete(listener); },
  };
});
vi.mock("@/features/video-playback/api/playback-api", () => ({
  requestPlayback: vi.fn(),
}));

const grant = {
  renditionUrl: "https://playback.test/rendition.mp4",
  thumbnailUrl: "https://playback.test/thumb.webp",
  posterUrl: "https://playback.test/poster.webp",
  expiresAt: new Date(Date.now() + 300_000).toISOString(),
};

beforeEach(() => { state.id = "account-a"; state.listeners.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("loads playback on the page and clears the media source on unmount", async () => {
  vi.mocked(requestPlayback).mockResolvedValue(grant);
  const view = render(<VideoPlayer videoId="video-a" userId="account-a" />);
  const video = await waitFor(() => {
    const node = document.querySelector("video");
    expect(node).toBeTruthy();
    return node!;
  });
  expect(video.getAttribute("src")).toBe(grant.renditionUrl);
  expect(video.getAttribute("poster")).toBe(grant.posterUrl);
  expect(video.hasAttribute("controls")).toBe(true);
  expect(video.hasAttribute("playsinline") || video.hasAttribute("playsInline")).toBe(true);
  expect(screen.queryByRole("dialog")).toBeNull();
  view.unmount();
  expect(document.querySelector("video")).toBeNull();
});

it("does not keep a previous account source after the signed-in user changes", async () => {
  vi.mocked(requestPlayback).mockResolvedValue(grant);
  const view = render(<VideoPlayer videoId="video-a" userId="account-a" />);
  await waitFor(() => expect(document.querySelector("video")?.getAttribute("src")).toBe(grant.renditionUrl));
  state.id = "account-b";
  for (const listener of state.listeners) listener();
  view.rerender(<VideoPlayer videoId="video-a" userId="account-a" />);
  await waitFor(() => expect(document.querySelector("video")).toBeNull());
});

it("retries playback after an error", async () => {
  vi.mocked(requestPlayback).mockRejectedValueOnce(new Error("offline")).mockResolvedValue(grant);
  render(<VideoPlayer videoId="video-a" userId="account-a" />);
  expect(await screen.findByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(document.querySelector("video")?.getAttribute("src")).toBe(grant.renditionUrl));
});
