// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  SIDEBAR_COLLAPSED_KEY,
  getServerSidebarCollapsed,
  getSidebarCollapsed,
  resetSidebarPreferenceForTests,
  setSidebarCollapsed,
} from "./sidebar-preference";

describe("sidebar preference", () => {
  beforeEach(() => {
    resetSidebarPreferenceForTests();
    localStorage.clear();
  });

  afterEach(() => {
    resetSidebarPreferenceForTests();
    localStorage.clear();
  });

  it("stores only a collapsed flag", () => {
    setSidebarCollapsed(true);
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe("1");
    expect(getSidebarCollapsed()).toBe(true);
    expect(Object.keys(localStorage)).toEqual([SIDEBAR_COLLAPSED_KEY]);

    setSidebarCollapsed(false);
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe("0");
    expect(getSidebarCollapsed()).toBe(false);
  });

  it("keeps the server snapshot expanded so hydration can match", () => {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    expect(getServerSidebarCollapsed()).toBe(false);
    expect(getSidebarCollapsed()).toBe(true);
  });
});
