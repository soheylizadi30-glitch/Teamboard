import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/guards/jwt-auth.guard';
import { type Membership, Role } from '../generated/prisma/client';
import { CurrentMembership } from './decorators/current-membership.decorator';
import { WorkspaceRole } from './decorators/workspace-role.decorator';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';
import {
  WorkspaceMember,
  WorkspacesService,
  WorkspaceWithRole,
} from './workspaces.service';

@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  // Any logged-in user can create a workspace; they become its OWNER.
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateWorkspaceDto,
  ): Promise<WorkspaceWithRole> {
    return this.workspaces.create(user.id, dto);
  }

  // Only returns the caller's own workspaces, so no role check is needed.
  @Get()
  findMine(@CurrentUser() user: AuthUser): Promise<WorkspaceWithRole[]> {
    return this.workspaces.findAllForUser(user.id);
  }

  @Get(':workspaceId')
  @WorkspaceRole(Role.MEMBER)
  findOne(
    @Param('workspaceId') workspaceId: string,
    @CurrentMembership() membership: Membership,
  ): Promise<WorkspaceWithRole> {
    return this.workspaces.findOne(workspaceId, membership.role);
  }

  @Get(':workspaceId/members')
  @WorkspaceRole(Role.MEMBER)
  findMembers(
    @Param('workspaceId') workspaceId: string,
  ): Promise<WorkspaceMember[]> {
    return this.workspaces.findMembers(workspaceId);
  }

  @Patch(':workspaceId')
  @WorkspaceRole(Role.ADMIN)
  update(
    @Param('workspaceId') workspaceId: string,
    @CurrentMembership() membership: Membership,
    @Body() dto: UpdateWorkspaceDto,
  ): Promise<WorkspaceWithRole> {
    return this.workspaces.update(workspaceId, membership.role, dto);
  }

  @Delete(':workspaceId')
  @WorkspaceRole(Role.OWNER)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('workspaceId') workspaceId: string): Promise<void> {
    return this.workspaces.remove(workspaceId);
  }
}
