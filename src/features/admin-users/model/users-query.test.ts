import { describe, expect, it } from "vitest";
import { hasTableCriteria, toListQuery } from "./users-query";

const base = {
  page: 2,
  limit: 20 as const,
  search: "",
  role: "" as const,
  status: "" as const,
  emailVerified: "" as const,
};

describe("toListQuery", () => {
  it("omits empty filters and keeps emailVerified false", () => {
    expect(toListQuery(base)).toEqual({ page: 2, limit: 20 });
    expect(toListQuery({ ...base, page: 1, emailVerified: "false", search: "ada", role: "USER", status: "disabled" })).toEqual({
      page: 1,
      limit: 20,
      search: "ada",
      role: "USER",
      status: "disabled",
      emailVerified: false,
    });
  });

  it("serializes emailVerified true", () => {
    expect(toListQuery({ ...base, emailVerified: "true" }).emailVerified).toBe(true);
  });
});

describe("hasTableCriteria", () => {
  it("is false only when search and filters are empty", () => {
    expect(hasTableCriteria(base)).toBe(false);
    expect(hasTableCriteria({ ...base, search: "ada" })).toBe(true);
    expect(hasTableCriteria({ ...base, emailVerified: "false" })).toBe(true);
  });
});
