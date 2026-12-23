import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { Role } from '../../generated/prisma/client';
import { WorkspaceRoleGuard } from '../guards/workspace-role.guard';
import { WORKSPACE_ROLE_KEY } from '../workspace-roles';

/**
 * Protects a route that has a `:workspaceId` param: the caller must be a member
 * of that workspace with at least `minRole` (OWNER > ADMIN > MEMBER).
 *
 * @example @WorkspaceRole(Role.ADMIN) // ADMIN or OWNER
 */
export const WorkspaceRole = (minRole: Role = Role.MEMBER) =>
  applyDecorators(
    SetMetadata(WORKSPACE_ROLE_KEY, minRole),
    UseGuards(WorkspaceRoleGuard),
  );
