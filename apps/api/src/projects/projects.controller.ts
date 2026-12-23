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
import { Project, Role } from '../generated/prisma/client';
import { WorkspaceRole } from '../workspaces/decorators/workspace-role.decorator';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { ProjectsService } from './projects.service';

/**
 * Shallow nesting:
 * - collection routes live under their workspace: /workspaces/:workspaceId/projects
 * - single-project routes stand alone: /projects/:projectId, and the guard
 *   finds the workspace from the project itself.
 *
 * Reading needs MEMBER; creating, editing and deleting projects needs ADMIN.
 */
@Controller()
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Post('workspaces/:workspaceId/projects')
  @WorkspaceRole(Role.ADMIN)
  create(
    @Param('workspaceId') workspaceId: string,
    @Body() dto: CreateProjectDto,
  ): Promise<Project> {
    return this.projects.create(workspaceId, dto);
  }

  @Get('workspaces/:workspaceId/projects')
  @WorkspaceRole(Role.MEMBER)
  findAll(@Param('workspaceId') workspaceId: string): Promise<Project[]> {
    return this.projects.findAllInWorkspace(workspaceId);
  }

  @Get('projects/:projectId')
  @WorkspaceRole(Role.MEMBER, { resource: 'project' })
  findOne(@Param('projectId') projectId: string): Promise<Project> {
    return this.projects.findOne(projectId);
  }

  @Patch('projects/:projectId')
  @WorkspaceRole(Role.ADMIN, { resource: 'project' })
  update(
    @Param('projectId') projectId: string,
    @Body() dto: UpdateProjectDto,
  ): Promise<Project> {
    return this.projects.update(projectId, dto);
  }

  @Delete('projects/:projectId')
  @WorkspaceRole(Role.ADMIN, { resource: 'project' })
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('projectId') projectId: string): Promise<void> {
    return this.projects.remove(projectId);
  }
}
