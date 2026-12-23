import { Injectable } from '@nestjs/common';
import { Project } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

/**
 * Access checks are done by WorkspaceRoleGuard before these methods run:
 * every workspaceId/projectId received here is one the caller may use.
 */
@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  create(workspaceId: string, dto: CreateProjectDto): Promise<Project> {
    return this.prisma.project.create({
      data: {
        name: dto.name,
        description: dto.description,
        workspaceId,
      },
    });
  }

  findAllInWorkspace(workspaceId: string): Promise<Project[]> {
    return this.prisma.project.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'asc' },
    });
  }

  findOne(projectId: string): Promise<Project> {
    return this.prisma.project.findUniqueOrThrow({ where: { id: projectId } });
  }

  update(projectId: string, dto: UpdateProjectDto): Promise<Project> {
    // undefined fields are left unchanged by Prisma; null clears description.
    return this.prisma.project.update({
      where: { id: projectId },
      data: { name: dto.name, description: dto.description },
    });
  }

  /** Cascades to the project's tasks. */
  async remove(projectId: string): Promise<void> {
    await this.prisma.project.delete({ where: { id: projectId } });
  }
}
