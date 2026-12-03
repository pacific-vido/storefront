import { describe, expect, it } from "vitest";
import { parseAdminUser, parseAdminUserList } from "./admin-user";

const user = {
  id: "6d5f6c1a-1c2b-4d3e-8f90-123456789abc",
  email: "ada@example.com",
  displayName: "Ada",
  globalRole: "SUPER_ADMIN",
  emailVerified: true,
  disabledAt: null,
  createdAt: "2026-12-03T10:00:00.000Z",
  updatedAt: "2026-12-03T11:00:00.000Z",
  passwordHash: "secret-hash",
  tokenHash: "token-hash",
};

describe("parseAdminUser", () => {
  it("keeps the admin profile fields and drops secrets", () => {
    expect(parseAdminUser(user)).toEqual({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      globalRole: "SUPER_ADMIN",
      emailVerified: true,
      disabledAt: null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    });
    expect(parseAdminUser(user)).not.toHaveProperty("passwordHash");
  });

  it("accepts a disabled timestamp and rejects an unknown role", () => {
    expect(parseAdminUser({ ...user, disabledAt: "2026-12-04T10:00:00.000Z" })?.disabledAt).toBe(
      "2026-12-04T10:00:00.000Z",
    );
    expect(parseAdminUser({ ...user, globalRole: "OWNER" })).toBeNull();
    expect(parseAdminUser({ ...user, disabledAt: "not-a-date" })).toBeNull();
    expect(parseAdminUser(null)).toBeNull();
  });
});

describe("parseAdminUserList", () => {
  it("reads an empty page", () => {
    expect(
      parseAdminUserList({
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      }),
    ).toEqual({
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  });

  it("rejects a list whose item is not an admin user", () => {
    expect(
      parseAdminUserList({
        items: [{ ...user, emailVerified: "yes" }],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      }),
    ).toBeNull();
  });
});
