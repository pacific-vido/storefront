import { describe, expect, it } from "vitest";
import { pageWithinRange, toListRoomsQuery } from "./rooms-query";

describe("rooms list query", () => {
  it("sends scope with the page and drops an empty search", () => {
    expect(toListRoomsQuery({ page: 2, limit: 20, search: "", scope: "owned" })).toEqual({
      page: 2,
      limit: 20,
      scope: "owned",
    });
  });

  it("caps the page size at 100", () => {
    expect(toListRoomsQuery({ page: 1, limit: 500, search: "training", scope: "all" }).limit).toBe(100);
  });

  it("moves an empty or short page back to a real page", () => {
    expect(pageWithinRange(2, 0)).toBe(1);
    expect(pageWithinRange(4, 2)).toBe(2);
    expect(pageWithinRange(1, 3)).toBe(1);
  });
});
