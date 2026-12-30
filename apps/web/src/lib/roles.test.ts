import { describe, expect, it } from "vitest";
import { hasAtLeastRole } from "./roles";

describe("hasAtLeastRole (same ranking as the API)", () => {
  it.each([
    ["OWNER", "ADMIN", true],
    ["ADMIN", "ADMIN", true],
    ["MEMBER", "ADMIN", false],
    ["ADMIN", "OWNER", false],
    ["MEMBER", "MEMBER", true],
  ] as const)("%s at least %s → %s", (role, minRole, expected) => {
    expect(hasAtLeastRole(role, minRole)).toBe(expected);
  });
});
