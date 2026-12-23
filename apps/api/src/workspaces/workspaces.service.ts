import { Injectable } from '@nestjs/common';
import { Role, Workspace } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PublicUser, publicUserSelect } from '../users/users.service';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';

/** A workspace as seen by one user: includes that user's role in it. */
export type WorkspaceWithRole = Workspace & { role: Role };

export interface WorkspaceMember {
  membershipId: string;
  role: Role;
  joinedAt: Date;
  user: PublicUser;
}

/**
 * Access checks are done by WorkspaceRoleGuard before these methods run,
 * so methods that take a workspaceId can trust that the caller may use it.
 */
@Injectable()
export class WorkspacesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Creates the workspace and the creator's OWNER membership in one transaction. */
  async create(
    userId: string,
    dto: CreateWorkspaceDto,
  ): Promise<WorkspaceWithRole> {
    const workspace = await this.prisma.workspace.create({
      data: {
        name: dto.name,
        // Nested write: both rows are created atomically, or neither is.
        memberships: { create: { userId, role: Role.OWNER } },
      },
    });
    return { ...workspace, role: Role.OWNER };
  }

  /** Only the workspaces the user is a member of. */
  async findAllForUser(userId: string): Promise<WorkspaceWithRole[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      include: { workspace: true },
      orderBy: { workspace: { createdAt: 'asc' } },
    });
    return memberships.map(({ workspace, role }) => ({ ...workspace, role }));
  }

  async findOne(workspaceId: string, role: Role): Promise<WorkspaceWithRole> {
    const workspace = await this.prisma.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
    });
    return { ...workspace, role };
  }

  async findMembers(workspaceId: string): Promise<WorkspaceMember[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { workspaceId },
      select: {
        id: true,
        role: true,
        createdAt: true,
        user: { select: publicUserSelect },
      },
      orderBy: { createdAt: 'asc' },
    });
    return memberships.map(({ id, role, createdAt, user }) => ({
      membershipId: id,
      role,
      joinedAt: createdAt,
      user,
    }));
  }

  async update(
    workspaceId: string,
    role: Role,
    dto: UpdateWorkspaceDto,
  ): Promise<WorkspaceWithRole> {
    const workspace = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { name: dto.name },
    });
    return { ...workspace, role };
  }

  /** Cascades to memberships, invitations, projects, tasks and labels. */
  async remove(workspaceId: string): Promise<void> {
    await this.prisma.workspace.delete({ where: { id: workspaceId } });
  }
}
