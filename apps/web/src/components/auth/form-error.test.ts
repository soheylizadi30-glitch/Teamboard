import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/client";
import { errorMessages } from "./form-error";

describe("errorMessages", () => {
  it("shows the API's own messages", () => {
    expect(errorMessages(new ApiError(401, ["Invalid email or password"]))).toEqual([
      "Invalid email or password",
    ]);
  });

  it("says the server is down for a 5xx without a message", () => {
    expect(errorMessages(new ApiError(500, []))[0]).toMatch(/server is not responding/);
  });

  it("says the server is down for a network failure", () => {
    expect(errorMessages(new TypeError("Failed to fetch"))[0]).toMatch(
      /server is not responding/,
    );
  });

  it("falls back to a generic message", () => {
    expect(errorMessages(new Error("?"))[0]).toBe("Something went wrong. Please try again.");
  });
});
