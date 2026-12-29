import { Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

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

/**
 * How to find the workspace that owns the resource named in the URL.
 * The workspace always comes from the database, never from the client, so a
 * caller cannot pair a resource with a workspace it does not belong to (IDOR).
 */
interface ResourceResolver {
  /** Route param holding the resource id. */
  param: string;
  /** 404 message when the resource is missing or the caller is not a member. */
  notFound: string;
  /** Returns the owning workspace id, or null if the resource does not exist. */
  resolveWorkspaceId(prisma: PrismaService, id: string): Promise<string | null>;
}

export const RESOURCE_RESOLVERS = {
  workspace: {
    param: 'workspaceId',
    notFound: 'Workspace not found',
    // Membership lookup itself proves the workspace exists.
    resolveWorkspaceId: (_prisma, id) => Promise.resolve(id),
  },
  project: {
    param: 'projectId',
    notFound: 'Project not found',
    resolveWorkspaceId: async (prisma, id) =>
      (
        await prisma.project.findUnique({
          where: { id },
          select: { workspaceId: true },
        })
      )?.workspaceId ?? null,
  },
  task: {
    param: 'taskId',
    notFound: 'Task not found',
    // task -> project -> workspace
    resolveWorkspaceId: async (prisma, id) =>
      (
        await prisma.task.findUnique({
          where: { id },
          select: { project: { select: { workspaceId: true } } },
        })
      )?.project.workspaceId ?? null,
  },
  label: {
    param: 'labelId',
    notFound: 'Label not found',
    resolveWorkspaceId: async (prisma, id) =>
      (
        await prisma.label.findUnique({
          where: { id },
          select: { workspaceId: true },
        })
      )?.workspaceId ?? null,
  },
} satisfies Record<string, ResourceResolver>;

export type WorkspaceResource = keyof typeof RESOURCE_RESOLVERS;

/** Stored by @WorkspaceRole() as route metadata. */
export interface WorkspaceRoleOptions {
  minRole: Role;
  resource: WorkspaceResource;
}
