import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import { Membership } from '../../generated/prisma/client';

/**
 * Injects the caller's membership that WorkspaceRoleGuard loaded.
 * Only use on routes protected by @WorkspaceRole().
 */
export const CurrentMembership = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Membership | undefined =>
    ctx.switchToHttp().getRequest<Request>().membership,
);
