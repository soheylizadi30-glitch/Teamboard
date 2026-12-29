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
  Put,
} from '@nestjs/common';
import { type Label, type Membership, Role } from '../generated/prisma/client';
import { CurrentMembership } from '../workspaces/decorators/current-membership.decorator';
import { WorkspaceRole } from '../workspaces/decorators/workspace-role.decorator';
import { CreateLabelDto } from './dto/create-label.dto';
import { UpdateLabelDto } from './dto/update-label.dto';
import { LabelsService } from './labels.service';

/**
 * Labels are a workspace's shared vocabulary: ADMINs manage them, every MEMBER
 * can put them on tasks or take them off.
 */
@Controller()
export class LabelsController {
  constructor(private readonly labels: LabelsService) {}

  @Post('workspaces/:workspaceId/labels')
  @WorkspaceRole(Role.ADMIN)
  create(
    @Param('workspaceId') workspaceId: string,
    @Body() dto: CreateLabelDto,
  ): Promise<Label> {
    return this.labels.create(workspaceId, dto);
  }

  @Get('workspaces/:workspaceId/labels')
  @WorkspaceRole(Role.MEMBER)
  findAll(@Param('workspaceId') workspaceId: string): Promise<Label[]> {
    return this.labels.findAllInWorkspace(workspaceId);
  }

  @Patch('labels/:labelId')
  @WorkspaceRole(Role.ADMIN, { resource: 'label' })
  update(
    @Param('labelId') labelId: string,
    @Body() dto: UpdateLabelDto,
  ): Promise<Label> {
    return this.labels.update(labelId, dto);
  }

  @Delete('labels/:labelId')
  @WorkspaceRole(Role.ADMIN, { resource: 'label' })
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('labelId') labelId: string): Promise<void> {
    return this.labels.remove(labelId);
  }

  // PUT: idempotent, the pair (task, label) in the URL identifies the link.
  @Put('tasks/:taskId/labels/:labelId')
  @WorkspaceRole(Role.MEMBER, { resource: 'task' })
  @HttpCode(HttpStatus.NO_CONTENT)
  attach(
    @Param('taskId') taskId: string,
    @Param('labelId') labelId: string,
    @CurrentMembership() membership: Membership,
  ): Promise<void> {
    return this.labels.attach(taskId, labelId, membership.workspaceId);
  }

  @Delete('tasks/:taskId/labels/:labelId')
  @WorkspaceRole(Role.MEMBER, { resource: 'task' })
  @HttpCode(HttpStatus.NO_CONTENT)
  detach(
    @Param('taskId') taskId: string,
    @Param('labelId') labelId: string,
    @CurrentMembership() membership: Membership,
  ): Promise<void> {
    return this.labels.detach(taskId, labelId, membership.workspaceId);
  }
}
