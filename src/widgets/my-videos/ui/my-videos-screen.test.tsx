// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MyVideosScreen } from "./my-videos-screen";
import { videosApi, type VideoPage } from "@/features/video-upload";

const state = vi.hoisted(() => ({
  id: "account-a", listeners: new Set<() => void>(), endLocalSession: vi.fn(), push: vi.fn(),
}));
vi.mock("@/features/auth", () => {
  const snapshot = () => ({ status: "authenticated", user: { id: state.id, displayName: "Ada" } });
  return {
    useAuth: snapshot, getAuthSnapshot: snapshot, endLocalSession: state.endLocalSession,
    subscribeAuth: (listener: () => void) => { state.listeners.add(listener); return () => state.listeners.delete(listener); },
  };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: state.push, replace: state.push }),
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
    "aria-label": label,
  }: {
    href: string;
    children?: React.ReactNode;
    className?: string;
    "aria-label"?: string;
  }) => (
    <a href={href} className={className} aria-label={label}>
      {children}
    </a>
  ),
}));
const empty: VideoPage = { items: [], pageInfo: { page: 1, limit: 20, total: 0, totalPages: 0 } };
const listing: VideoPage = {
  items: [{ videoId: "video-a", title: "Account A clip", description: "Synthetic", visibility: "PRIVATE", processingStatus: "PROCESSING", failureCode: null, createdAt: "2026-12-22", byteSize: "1024" }],
  pageInfo: { page: 1, limit: 20, total: 1, totalPages: 1 },
};
beforeEach(() => { state.id = "account-a"; state.listeners.clear(); state.push.mockReset(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("renders server status and a link to the upload page", async () => {
  const list = vi.spyOn(videosApi, "list").mockResolvedValue(listing);
  render(<MyVideosScreen />);
  expect(await screen.findByText("Account A clip")).toBeTruthy();
  expect(screen.getByText("Ada")).toBeTruthy();
  expect(document.querySelector('img[src="/videos/thumbnail-placeholder.svg"]')).toBeTruthy();
  expect(screen.getByText("Processing")).toBeTruthy();
  expect(screen.queryByText("READY")).toBeNull();
  expect(screen.queryByText("PROCESSING")).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByLabelText("Video file")).toBeNull();
  expect(screen.queryByRole("button", { name: "Watch" })).toBeNull();
  expect(screen.getByRole("button", { name: "Actions for Account A clip" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Upload video" }).getAttribute("href")).toBe("/videos/upload");
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
});

it("opens a READY video from the card or the menu and does not request playback for the list", async () => {
  const ready: VideoPage = {
    items: [{ videoId: "video-ready", title: "Ready clip", description: "", visibility: "PRIVATE", processingStatus: "READY", failureCode: null, createdAt: "2026-12-22", byteSize: "1024" }],
    pageInfo: { page: 1, limit: 20, total: 1, totalPages: 1 },
  };
  vi.spyOn(videosApi, "list").mockResolvedValue(ready);
  const playback = await import("@/features/video-playback");
  const request = vi.spyOn(playback, "requestPlayback");
  render(<MyVideosScreen />);
  expect(await screen.findByRole("link", { name: "Ready clip" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Ready clip" }).getAttribute("href")).toBe("/videos/video-ready");
  expect(screen.getByRole("link", { name: "Watch Ready clip" }).getAttribute("href")).toBe("/videos/video-ready");
  expect(screen.queryByRole("button", { name: "Watch" })).toBeNull();
  expect(screen.queryByText("READY")).toBeNull();
  expect(request).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Actions for Ready clip" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("menuitem", { name: "Watch" }));
  expect(state.push).toHaveBeenCalledWith("/videos/video-ready");

  fireEvent.click(screen.getByText("Ada"));
  expect(state.push).toHaveBeenCalledWith("/videos/video-ready");
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("does not open playback when a processing card is clicked", async () => {
  vi.spyOn(videosApi, "list").mockResolvedValue(listing);
  const playback = await import("@/features/video-playback");
  const request = vi.spyOn(playback, "requestPlayback");
  render(<MyVideosScreen />);
  expect(await screen.findByText("Account A clip")).toBeTruthy();
  fireEvent.click(screen.getByText("Account A clip"));
  expect(state.push).not.toHaveBeenCalled();
  expect(screen.queryByRole("link", { name: "Account A clip" })).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it("aborts account A request and never displays its late response under account B", async () => {
  let resolveA: (result: VideoPage) => void = () => {};
  const pending = new Promise<VideoPage>((resolve) => { resolveA = resolve; });
  const list = vi.spyOn(videosApi, "list").mockReturnValueOnce(pending).mockResolvedValue(empty);
  const view = render(<MyVideosScreen />);
  await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
  const signal = list.mock.calls[0]![1];
  state.id = "account-b";
  for (const listener of state.listeners) listener();
  view.rerender(<MyVideosScreen />);
  expect(signal.aborted).toBe(true);
  expect(await screen.findByText("No videos yet")).toBeTruthy();
  resolveA(listing);
  await pending;
  expect(screen.queryByText("Account A clip")).toBeNull();
});
