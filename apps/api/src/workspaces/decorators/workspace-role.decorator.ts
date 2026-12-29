import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { Role } from '../../generated/prisma/client';
import { WorkspaceRoleGuard } from '../guards/workspace-role.guard';
import {
  WORKSPACE_ROLE_KEY,
  WorkspaceResource,
  WorkspaceRoleOptions,
} from '../workspace-access';

/**
 * Protects a route: the caller must be a member, with at least `minRole`
 * (OWNER > ADMIN > MEMBER), of the workspace that owns the resource in the URL.
 *
 * `resource` says which route param identifies it:
 * - 'workspace' (default): `:workspaceId`
 * - 'project': `:projectId`, and the workspace is looked up from the project
 * - 'task': `:taskId`, looked up through the task's project
 * - 'label': `:labelId`
 *
 * @example @WorkspaceRole(Role.ADMIN)                          // /workspaces/:workspaceId
 * @example @WorkspaceRole(Role.MEMBER, { resource: 'project' }) // /projects/:projectId
 */
export const WorkspaceRole = (
  minRole: Role = Role.MEMBER,
  { resource = 'workspace' }: { resource?: WorkspaceResource } = {},
) =>
  applyDecorators(
    SetMetadata(WORKSPACE_ROLE_KEY, {
      minRole,
      resource,
    } satisfies WorkspaceRoleOptions),
    UseGuards(WorkspaceRoleGuard),
  );
