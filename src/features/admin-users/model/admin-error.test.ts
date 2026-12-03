import { describe, expect, it } from "vitest";
import { ApiError } from "@/shared";
import { adminErrorMessage } from "./admin-error";

describe("adminErrorMessage", () => {
  it("maps the last-admin and eligibility conflicts", () => {
    expect(adminErrorMessage(new ApiError("conflict", 409, "ignored", "LAST_ACTIVE_SUPER_ADMIN"))).toBe(
      "At least one active super administrator must remain.",
    );
    expect(adminErrorMessage(new ApiError("conflict", 409, "PrismaClientKnownRequestError", "SUPER_ADMIN_TARGET_NOT_ELIGIBLE"))).toBe(
      "Only an enabled user with a verified email can become a super administrator.",
    );
    expect(adminErrorMessage(new ApiError("conflict", 409, "PrismaClientKnownRequestError", "SUPER_ADMIN_TARGET_NOT_ELIGIBLE"))).not.toContain(
      "Prisma",
    );
  });

  it("maps HTTP failures without the server payload", () => {
    expect(adminErrorMessage(new ApiError("validation", 400))).toContain("invalid");
    expect(adminErrorMessage(new ApiError("unauthorized", 401))).toContain("session");
    expect(adminErrorMessage(new ApiError("forbidden", 403))).toContain("permission");
    expect(adminErrorMessage(new ApiError("not-found", 404))).toContain("not found");
    expect(adminErrorMessage(new ApiError("rate-limit", 429))).toContain("Too many");
    expect(adminErrorMessage(new ApiError("network", null))).toContain("connection");
    expect(adminErrorMessage(new ApiError("server", 500, "PrismaClientKnownRequestError"))).toBe(
      "Something went wrong. Try again.",
    );
  });
});
