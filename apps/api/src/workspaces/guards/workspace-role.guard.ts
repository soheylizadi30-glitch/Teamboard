import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isUUID } from 'class-validator';
import { Request } from 'express';
import { Membership, Role } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { hasAtLeastRole, WORKSPACE_ROLE_KEY } from '../workspace-roles';

// Lets `request.membership` be typed everywhere in the app.
declare module 'express' {
  interface Request {
    membership?: Membership;
  }
}

/**
 * Checks that the authenticated user is a member of the workspace in the URL
 * (`:workspaceId`) with at least the role set by @WorkspaceRole().
 *
 * - Not a member (or no such workspace): 404, so outsiders cannot even learn
 *   that the workspace exists.
 * - Member with a lower role: 403.
 *
 * Runs after the global JwtAuthGuard, so `request.user` is set.
 */
@Injectable()
export class WorkspaceRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const minRole =
      this.reflector.getAllAndOverride<Role | undefined>(WORKSPACE_ROLE_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? Role.MEMBER;

    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException();
    }

    // Guards run before pipes, so ParseUUIDPipe has not checked the id yet.
    // A non-UUID would make Postgres throw (500), so treat it as "not found".
    const workspaceId = request.params.workspaceId;
    if (typeof workspaceId !== 'string' || !isUUID(workspaceId)) {
      throw new NotFoundException('Workspace not found');
    }

    // Uses the @@unique([userId, workspaceId]) index.
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: user.id, workspaceId } },
    });
    if (!membership) {
      throw new NotFoundException('Workspace not found');
    }

    if (!hasAtLeastRole(membership.role, minRole)) {
      throw new ForbiddenException(`This action requires the ${minRole} role`);
    }

    request.membership = membership;
    return true;
  }
}
