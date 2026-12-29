import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import { Label, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLabelDto } from './dto/create-label.dto';
import { UpdateLabelDto } from './dto/update-label.dto';

/**
 * Access to the workspace, label or task in the guarded URL param is checked by
 * WorkspaceRoleGuard. On /tasks/:taskId/labels/:labelId only the task is guarded,
 * so the label is checked here.
 */
@Injectable()
export class LabelsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(workspaceId: string, dto: CreateLabelDto): Promise<Label> {
    try {
      return await this.prisma.label.create({
        data: { name: dto.name, color: dto.color, workspaceId },
      });
    } catch (error) {
      throw this.duplicateNameOr(error);
    }
  }

  findAllInWorkspace(workspaceId: string): Promise<Label[]> {
    return this.prisma.label.findMany({
      where: { workspaceId },
      orderBy: { name: 'asc' },
    });
  }

  async update(labelId: string, dto: UpdateLabelDto): Promise<Label> {
    try {
      return await this.prisma.label.update({
        where: { id: labelId },
        data: { name: dto.name, color: dto.color },
      });
    } catch (error) {
      throw this.duplicateNameOr(error);
    }
  }

  /** Cascades to TaskLabel: the label disappears from every task. */
  async remove(labelId: string): Promise<void> {
    await this.prisma.label.delete({ where: { id: labelId } });
  }

  /** Idempotent: attaching a label the task already has changes nothing. */
  async attach(
    taskId: string,
    labelId: string,
    workspaceId: string,
  ): Promise<void> {
    await this.assertLabelInWorkspace(labelId, workspaceId);
    await this.prisma.taskLabel.upsert({
      where: { taskId_labelId: { taskId, labelId } },
      create: { taskId, labelId },
      update: {},
    });
  }

  /** Idempotent: detaching a label the task does not have changes nothing. */
  async detach(
    taskId: string,
    labelId: string,
    workspaceId: string,
  ): Promise<void> {
    await this.assertLabelInWorkspace(labelId, workspaceId);
    await this.prisma.taskLabel.deleteMany({ where: { taskId, labelId } });
  }

  /** A label of another workspace answers exactly like one that does not exist. */
  private async assertLabelInWorkspace(
    labelId: string,
    workspaceId: string,
  ): Promise<void> {
    const label = isUUID(labelId)
      ? await this.prisma.label.findUnique({
          where: { id: labelId },
          select: { workspaceId: true },
        })
      : null;
    if (!label || label.workspaceId !== workspaceId) {
      throw new NotFoundException('Label not found');
    }
  }

  /** @@unique([workspaceId, name]) violation → 409; anything else is rethrown. */
  private duplicateNameOr(error: unknown): unknown {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return new ConflictException(
        'A label with this name already exists in the workspace',
      );
    }
    return error;
  }
}
