// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MyVideosScreen } from "./my-videos-screen";
import { videosApi, type VideoPage } from "@/features/video-upload";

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
const empty: VideoPage = { items: [], pageInfo: { page: 1, limit: 20, total: 0, totalPages: 0 } };
const listing: VideoPage = {
  items: [{ videoId: "video-a", title: "Account A clip", description: "Synthetic", visibility: "PRIVATE", processingStatus: "PROCESSING", failureCode: null, createdAt: "2026-12-22", byteSize: "1024" }],
  pageInfo: { page: 1, limit: 20, total: 1, totalPages: 1 },
};
beforeEach(() => { state.id = "account-a"; state.listeners.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("renders server status, accessible upload fields, and validation", async () => {
  const list = vi.spyOn(videosApi, "list").mockResolvedValue(listing);
  render(<MyVideosScreen />);
  expect(await screen.findByText("Account A clip")).toBeTruthy();
  expect(screen.getByText("PROCESSING")).toBeTruthy();
  expect(screen.queryByText("READY")).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByLabelText("Video file")).toBeNull();
  expect(screen.queryByRole("button", { name: "Watch" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Upload video" }));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByRole("heading", { name: "Upload video" })).toBeTruthy();
  expect(within(dialog).getByLabelText("Video file")).toBeTruthy();
  expect(within(dialog).getByLabelText("Title")).toBeTruthy();
  expect(within(dialog).getByLabelText("Description (optional)")).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Start upload" }));
  expect(within(dialog).getByRole("alert").textContent).toContain("Choose a video");
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
});

it("fills the title from the chosen file and keeps the upload form inside the dialog", async () => {
  vi.spyOn(videosApi, "list").mockResolvedValue(empty);
  render(<MyVideosScreen />);
  expect(await screen.findByText("No videos yet")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Upload video" }));
  const dialog = screen.getByRole("dialog");
  const file = new File(["clip"], "Morning practice.mp4", { type: "video/mp4" });
  fireEvent.change(within(dialog).getByLabelText("Video file"), { target: { files: [file] } });
  expect(within(dialog).getByText("Morning practice.mp4")).toBeTruthy();
  expect((within(dialog).getByLabelText("Title") as HTMLInputElement).value).toBe("Morning practice");
  fireEvent.change(within(dialog).getByLabelText("Title"), { target: { value: "Edited title" } });
  fireEvent.change(within(dialog).getByLabelText("Description (optional)"), { target: { value: "Notes" } });
  expect((within(dialog).getByLabelText("Title") as HTMLInputElement).value).toBe("Edited title");
  expect((within(dialog).getByLabelText("Description (optional)") as HTMLTextAreaElement).value).toBe("Notes");
});

it("shows Watch only for a READY video and does not request playback for the list", async () => {
  const ready: VideoPage = {
    items: [{ videoId: "video-ready", title: "Ready clip", description: "", visibility: "PRIVATE", processingStatus: "READY", failureCode: null, createdAt: "2026-12-22", byteSize: "1024" }],
    pageInfo: { page: 1, limit: 20, total: 1, totalPages: 1 },
  };
  vi.spyOn(videosApi, "list").mockResolvedValue(ready);
  const playback = await import("@/features/video-playback");
  const request = vi.spyOn(playback, "requestPlayback");
  render(<MyVideosScreen />);
  expect(await screen.findByRole("button", { name: "Watch" })).toBeTruthy();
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
