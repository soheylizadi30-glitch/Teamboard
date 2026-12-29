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
import { type Membership, Role } from '../generated/prisma/client';
import { CurrentMembership } from '../workspaces/decorators/current-membership.decorator';
import { WorkspaceRole } from '../workspaces/decorators/workspace-role.decorator';
import { CreateTaskDto } from './dto/create-task.dto';
import { MoveTaskDto } from './dto/move-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { TasksService } from './tasks.service';

/**
 * Shallow nesting, like projects: /projects/:projectId/tasks for the board,
 * /tasks/:taskId for a single task (the guard finds the workspace through it).
 *
 * Every workspace member works on tasks. Deleting is further limited in the
 * service: MEMBERs can only delete tasks they created.
 */
@Controller()
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Post('projects/:projectId/tasks')
  @WorkspaceRole(Role.MEMBER, { resource: 'project' })
  create(
    @Param('projectId') projectId: string,
    @CurrentMembership() membership: Membership,
    @Body() dto: CreateTaskDto,
  ) {
    return this.tasks.create(projectId, membership, dto);
  }

  @Get('projects/:projectId/tasks')
  @WorkspaceRole(Role.MEMBER, { resource: 'project' })
  findBoard(@Param('projectId') projectId: string) {
    return this.tasks.findBoard(projectId);
  }

  @Get('tasks/:taskId')
  @WorkspaceRole(Role.MEMBER, { resource: 'task' })
  findOne(@Param('taskId') taskId: string) {
    return this.tasks.findOne(taskId);
  }

  @Patch('tasks/:taskId')
  @WorkspaceRole(Role.MEMBER, { resource: 'task' })
  update(
    @Param('taskId') taskId: string,
    @CurrentMembership() membership: Membership,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasks.update(taskId, membership, dto);
  }

  // 200, not 201: moving changes an existing task, it creates nothing.
  @Post('tasks/:taskId/move')
  @WorkspaceRole(Role.MEMBER, { resource: 'task' })
  @HttpCode(HttpStatus.OK)
  move(@Param('taskId') taskId: string, @Body() dto: MoveTaskDto) {
    return this.tasks.move(taskId, dto);
  }

  @Delete('tasks/:taskId')
  @WorkspaceRole(Role.MEMBER, { resource: 'task' })
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('taskId') taskId: string,
    @CurrentMembership() membership: Membership,
  ): Promise<void> {
    return this.tasks.remove(taskId, membership);
  }
}
