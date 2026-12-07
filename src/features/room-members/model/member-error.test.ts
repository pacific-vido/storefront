import { describe, expect, it } from "vitest";
import { ApiError } from "@/shared";
import { memberErrorMessage } from "./member-error";

describe("member error copy", () => {
  it("explains a failed invitation email without claiming it was sent", () => {
    expect(memberErrorMessage(new ApiError("server", 503, "Invitation email could not be sent."))).toBe(
      "The invitation email could not be sent, so the invitation was not created.",
    );
    expect(memberErrorMessage(new ApiError("server", 503, "smtp password leaked"))).toBe(
      "The invitation email could not be sent, so the invitation was not created.",
    );
  });

  it("maps known membership conflicts and hides unknown server text", () => {
    expect(memberErrorMessage(new ApiError("conflict", 409, "This person is already a member of the room."))).toBe(
      "This person is already a member of this room.",
    );
    expect(memberErrorMessage(new ApiError("conflict", 409, "An active invitation already exists for this email."))).toBe(
      "An active invitation already exists for this email.",
    );
    expect(memberErrorMessage(new ApiError("forbidden", 403, "The room owner cannot leave the room."))).toBe(
      "The room owner cannot leave the room.",
    );
    expect(memberErrorMessage(new ApiError("validation", 400, "Invitation is invalid or has expired."))).toBe(
      "This invitation is invalid or has expired.",
    );
    expect(memberErrorMessage(new ApiError("server", 500, "PrismaClientKnownRequestError token=secret"))).toBe(
      "Something went wrong. Try again.",
    );
    expect(memberErrorMessage(new ApiError("rate-limit", 429, "Too many invitation requests. Please try again later."))).toBe(
      "Too many invitation requests. Please try again later.",
    );
  });
});
