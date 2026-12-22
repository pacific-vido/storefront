// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { requestPlayback } from "@/features/video-playback";
import { VideoPlayerDialog } from "./video-player-dialog";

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

it("loads playback only after open and clears the media source on close", async () => {
  vi.mocked(requestPlayback).mockResolvedValue(grant);
  const onClose = vi.fn();
  const view = render(<VideoPlayerDialog videoId="video-a" title="Ready clip" userId="account-a" onClose={onClose} />);
  expect(await screen.findByText("Ready clip")).toBeTruthy();
  const video = await waitFor(() => {
    const node = document.querySelector("video");
    expect(node).toBeTruthy();
    return node!;
  });
  expect(video.getAttribute("src")).toBe(grant.renditionUrl);
  expect(video.getAttribute("poster")).toBe(grant.posterUrl);
  expect(video.hasAttribute("controls")).toBe(true);
  expect(video.hasAttribute("playsinline") || video.hasAttribute("playsInline")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(onClose).toHaveBeenCalled();
  view.unmount();
  expect(document.querySelector("video")).toBeNull();
});

it("does not keep a previous account source after the signed-in user changes", async () => {
  vi.mocked(requestPlayback).mockResolvedValue(grant);
  const view = render(<VideoPlayerDialog videoId="video-a" title="Ready clip" userId="account-a" onClose={() => undefined} />);
  await waitFor(() => expect(document.querySelector("video")?.getAttribute("src")).toBe(grant.renditionUrl));
  state.id = "account-b";
  for (const listener of state.listeners) listener();
  view.rerender(<VideoPlayerDialog videoId="video-a" title="Ready clip" userId="account-a" onClose={() => undefined} />);
  await waitFor(() => expect(document.querySelector("video")).toBeNull());
});
