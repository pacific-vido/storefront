// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { UploadVideoScreen } from "./upload-video-screen";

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

beforeEach(() => { state.id = "account-a"; state.listeners.clear(); state.push.mockReset(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("renders the upload form on the page and validates before starting", () => {
  render(<UploadVideoScreen />);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("heading", { name: "Upload video" })).toBeTruthy();
  expect(screen.getByLabelText("Video file")).toBeTruthy();
  expect(screen.getByLabelText("Title")).toBeTruthy();
  expect(screen.getByLabelText("Description (optional)")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Start upload" }));
  expect(screen.getByRole("alert").textContent).toContain("Choose a video");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(state.push).toHaveBeenCalledWith("/videos");
});

it("fills the title from the chosen file and keeps the upload form on the page", () => {
  render(<UploadVideoScreen />);
  const file = new File(["clip"], "Morning practice.mp4", { type: "video/mp4" });
  fireEvent.change(screen.getByLabelText("Video file"), { target: { files: [file] } });
  expect(screen.getByText("Morning practice.mp4")).toBeTruthy();
  expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Morning practice");
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Edited title" } });
  fireEvent.change(screen.getByLabelText("Description (optional)"), { target: { value: "Notes" } });
  expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Edited title");
  expect((screen.getByLabelText("Description (optional)") as HTMLTextAreaElement).value).toBe("Notes");
  expect(screen.queryByRole("dialog")).toBeNull();
});
