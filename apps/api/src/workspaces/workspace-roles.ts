import { Role } from '../generated/prisma/client';

/** Metadata key set by @WorkspaceRole() and read by WorkspaceRoleGuard. */
export const WORKSPACE_ROLE_KEY = 'workspaceRole';

/** Higher number = more permissions. OWNER can do everything ADMIN can, and so on. */
const ROLE_RANK: Record<Role, number> = {
  [Role.MEMBER]: 1,
  [Role.ADMIN]: 2,
  [Role.OWNER]: 3,
};

/** True if `role` is `minRole` or above. */
export function hasAtLeastRole(role: Role, minRole: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minRole];
}
