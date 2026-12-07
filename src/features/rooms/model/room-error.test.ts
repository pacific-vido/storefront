import { describe, expect, it } from "vitest";
import { ApiError } from "@/shared";
import { roomErrorMessage } from "./room-error";

describe("room errors", () => {
  it("uses one unavailable message for 404 and does not end the session for 403", () => {
    expect(roomErrorMessage(new ApiError("not-found", 404, "Room not found."))).toBe("Room not found or unavailable.");
    expect(roomErrorMessage(new ApiError("forbidden", 403, "Only the room owner can perform this action."))).toBe(
      "You do not have permission to perform this action.",
    );
    expect(roomErrorMessage(new ApiError("validation", 400, "title is invalid"))).toBe(
      "The room details are invalid. Check the values and try again.",
    );
    expect(roomErrorMessage(new ApiError("rate-limit", 429))).toBe("Too many requests. Wait a moment and try again.");
    expect(roomErrorMessage(new ApiError("network", null))).toBe(
      "We couldn't reach Pacificvido. Check your connection and try again.",
    );
    expect(roomErrorMessage(new ApiError("server", 500, "PrismaClientKnownRequestError"))).toBe(
      "Something went wrong. Try again.",
    );
  });
});
