import { describe, expect, it } from "vitest";
import { DEFAULT_AFTER_LOGIN, safeRedirectPath } from "./safe-redirect";

describe("safeRedirectPath", () => {
  it("keeps a path on this site", () => {
    expect(safeRedirectPath("/projects/123?task=abc")).toBe("/projects/123?task=abc");
  });

  it.each([
    ["missing", null],
    ["empty", ""],
    ["absolute URL", "https://evil.example/login"],
    ["protocol-relative URL", "//evil.example"],
    ["backslash trick", "/\\evil.example"],
    ["javascript: URL", "javascript:alert(1)"],
    ["relative path", "workspaces"],
  ])("falls back to the default for a %s", (_case, next) => {
    expect(safeRedirectPath(next)).toBe(DEFAULT_AFTER_LOGIN);
  });
});
