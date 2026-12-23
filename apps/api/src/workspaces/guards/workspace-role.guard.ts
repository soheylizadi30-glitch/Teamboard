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
import {
  hasAtLeastRole,
  RESOURCE_RESOLVERS,
  WORKSPACE_ROLE_KEY,
  WorkspaceRoleOptions,
} from '../workspace-access';

// Lets `request.membership` be typed everywhere in the app.
declare module 'express' {
  interface Request {
    membership?: Membership;
  }
}

/**
 * Checks that the authenticated user is a member, with at least the role set by
 * @WorkspaceRole(), of the workspace that owns the resource in the URL.
 *
 * - Resource missing, id malformed, or caller not a member: 404 with the same
 *   body in every case, so outsiders cannot learn whether something exists.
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
    const { minRole, resource } = this.reflector.getAllAndOverride<
      WorkspaceRoleOptions | undefined
    >(WORKSPACE_ROLE_KEY, [context.getHandler(), context.getClass()]) ?? {
      minRole: Role.MEMBER,
      resource: 'workspace',
    };
    const resolver = RESOURCE_RESOLVERS[resource];

    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException();
    }

    // Guards run before pipes, so ParseUUIDPipe has not checked the id yet.
    // A non-UUID would make Postgres throw (500), so treat it as "not found".
    const resourceId = request.params[resolver.param];
    if (typeof resourceId !== 'string' || !isUUID(resourceId)) {
      throw new NotFoundException(resolver.notFound);
    }

    // The workspace comes from the database, never from the client.
    const workspaceId = await resolver.resolveWorkspaceId(
      this.prisma,
      resourceId,
    );
    if (!workspaceId) {
      throw new NotFoundException(resolver.notFound);
    }

    // Uses the @@unique([userId, workspaceId]) index.
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: user.id, workspaceId } },
    });
    if (!membership) {
      throw new NotFoundException(resolver.notFound);
    }

    if (!hasAtLeastRole(membership.role, minRole)) {
      throw new ForbiddenException(`This action requires the ${minRole} role`);
    }

    request.membership = membership;
    return true;
  }
}
