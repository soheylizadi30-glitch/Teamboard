import type { Role } from "./api/types";

// Same ranking as the API (apps/api/src/workspaces/workspace-access.ts).
// Used only to show or hide actions: the API enforces the real rules.
const ROLE_RANK: Record<Role, number> = { MEMBER: 1, ADMIN: 2, OWNER: 3 };

export function hasAtLeastRole(role: Role, minRole: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minRole];
}

export const ROLE_LABEL: Record<Role, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  MEMBER: "Member",
};
