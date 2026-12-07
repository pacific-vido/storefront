// @vitest-environment happy-dom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TOAST_DURATION_MS, Toaster, clearToasts, notify } from "./toast";

afterEach(() => {
  cleanup();
  clearToasts();
  vi.useRealTimers();
});

describe("toast", () => {
  it("shows a notice in the top-right corner and then removes it", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => {
      notify("Invitation sent.");
    });

    const region = screen.getByRole("region", { name: "Notifications" });
    expect(region.className).toContain("top-4");
    expect(region.className).toContain("right-4");
    expect(within(region).getByRole("status").textContent).toBe("Invitation sent.");

    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS);
    });
    expect(screen.queryByText("Invitation sent.")).toBeNull();
  });

  it("shows a failure as an alert and clears it on request", () => {
    render(<Toaster />);
    act(() => {
      notify("You do not have permission to perform this action.", "alert");
    });
    expect(screen.getByRole("alert").textContent).toBe("You do not have permission to perform this action.");
    act(() => {
      clearToasts();
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
