import { describe, expect, it } from "vitest";
import { parseAuthAccount } from "./account";

const account = {
  id: "6d5f6c1a-1c2b-4d3e-8f90-123456789abc",
  email: "ada@example.com",
  displayName: "Ada",
  globalRole: "USER",
  emailVerified: true,
  avatar: null,
};

describe("parseAuthAccount", () => {
  it("reads the public profile and ignores the avatar", () => {
    expect(parseAuthAccount(account)).toEqual({
      id: account.id,
      email: account.email,
      displayName: account.displayName,
      globalRole: "USER",
      emailVerified: true,
    });
  });

  it("rejects a profile that is missing fields or has an unknown role", () => {
    expect(parseAuthAccount({ ...account, globalRole: "OWNER" })).toBeNull();
    expect(parseAuthAccount({ ...account, emailVerified: "yes" })).toBeNull();
    expect(parseAuthAccount(null)).toBeNull();
  });
});
