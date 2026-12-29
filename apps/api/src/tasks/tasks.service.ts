import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import {
  Label,
  Membership,
  Prisma,
  Role,
  Task,
  TaskStatus,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { publicUserSelect } from '../users/users.service';
import { hasAtLeastRole } from '../workspaces/workspace-access';
import { CreateTaskDto } from './dto/create-task.dto';
import { MoveTaskDto } from './dto/move-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';

/** Space between positions when appending or renumbering a column. */
const POSITION_GAP = 1000;
/** Below this gap, midpoints lose precision: the column is renumbered first. */
const MIN_POSITION_GAP = 1e-6;

/** Labels through the TaskLabel join table, alphabetically. */
const labelsInclude = {
  select: { label: true },
  orderBy: { label: { name: 'asc' } },
} satisfies Prisma.Task$labelsArgs;

/** Board card: the task, its assignee (public fields), labels and subtask count. */
const boardTaskInclude = {
  assignee: { select: publicUserSelect },
  labels: labelsInclude,
  _count: { select: { subtasks: true } },
} satisfies Prisma.TaskInclude;

const taskDetailInclude = {
  assignee: { select: publicUserSelect },
  createdBy: { select: publicUserSelect },
  labels: labelsInclude,
  subtasks: {
    include: { assignee: { select: publicUserSelect } },
    orderBy: [{ status: 'asc' }, { position: 'asc' }, { createdAt: 'asc' }],
  },
} satisfies Prisma.TaskInclude;

/** Turns `labels: [{ label: {...} }]` into `labels: [{...}]`: the join table stays internal. */
function withLabels<T extends { labels: { label: Label }[] }>(
  task: T,
): Omit<T, 'labels'> & { labels: Label[] } {
  return { ...task, labels: task.labels.map(({ label }) => label) };
}

/**
 * Tasks with the same project, parent and status form one ordered "column"
 * (for subtasks: one column inside their parent).
 */
type ColumnScope = Pick<Task, 'projectId' | 'parentId' | 'status'>;

/**
 * Access checks are done by WorkspaceRoleGuard before these methods run.
 * Ids that come from the request body (assignee, parent, neighbour) are
 * checked here, because the guard only knows about the URL.
 */
@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    projectId: string,
    membership: Membership,
    dto: CreateTaskDto,
  ) {
    const parentId = dto.parentId ?? null;
    if (parentId) {
      await this.assertValidParent(projectId, parentId);
    }
    if (dto.assigneeId) {
      await this.assertWorkspaceMember(membership.workspaceId, dto.assigneeId);
    }

    const status = dto.status ?? TaskStatus.TODO;
    const task = await this.prisma.task.create({
      data: {
        title: dto.title,
        description: dto.description,
        status,
        position: await this.bottomPosition({ projectId, parentId, status }),
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
        projectId,
        assigneeId: dto.assigneeId,
        createdById: membership.userId,
        parentId,
      },
      include: boardTaskInclude,
    });
    return withLabels(task);
  }

  /** Top-level tasks only, column by column, in board order. */
  async findBoard(projectId: string) {
    const tasks = await this.prisma.task.findMany({
      where: { projectId, parentId: null },
      include: boardTaskInclude,
      orderBy: [{ status: 'asc' }, { position: 'asc' }, { createdAt: 'asc' }],
    });
    return tasks.map(withLabels);
  }

  async findOne(taskId: string) {
    const task = await this.prisma.task.findUniqueOrThrow({
      where: { id: taskId },
      include: taskDetailInclude,
    });
    return withLabels(task);
  }

  async update(taskId: string, membership: Membership, dto: UpdateTaskDto) {
    if (dto.assigneeId) {
      await this.assertWorkspaceMember(membership.workspaceId, dto.assigneeId);
    }

    const task = await this.prisma.task.update({
      where: { id: taskId },
      // undefined leaves a field unchanged; null clears it.
      data: {
        title: dto.title,
        description: dto.description,
        dueDate:
          dto.dueDate === undefined
            ? undefined
            : dto.dueDate && new Date(dto.dueDate),
        assigneeId: dto.assigneeId,
      },
      include: boardTaskInclude,
    });
    return withLabels(task);
  }

  /** Drag & drop: puts the task right after `afterTaskId` in the `status` column. */
  async move(taskId: string, dto: MoveTaskDto) {
    const task = await this.prisma.task.findUniqueOrThrow({
      where: { id: taskId },
    });
    if (dto.afterTaskId === taskId) {
      throw new BadRequestException('A task cannot be placed after itself');
    }

    const column: ColumnScope = {
      projectId: task.projectId,
      parentId: task.parentId,
      status: dto.status,
    };
    const position = await this.positionAfter(
      column,
      taskId,
      dto.afterTaskId ?? null,
    );

    const moved = await this.prisma.task.update({
      where: { id: taskId },
      data: { status: dto.status, position },
      include: boardTaskInclude,
    });
    return withLabels(moved);
  }

  /** MEMBERs may delete only tasks they created; ADMIN and OWNER may delete any. */
  async remove(taskId: string, membership: Membership): Promise<void> {
    const task = await this.prisma.task.findUniqueOrThrow({
      where: { id: taskId },
      select: { createdById: true },
    });

    const isAdmin = hasAtLeastRole(membership.role, Role.ADMIN);
    if (!isAdmin && task.createdById !== membership.userId) {
      throw new ForbiddenException(
        'Only the creator of a task or an admin can delete it',
      );
    }

    // Cascades to the task's subtasks.
    await this.prisma.task.delete({ where: { id: taskId } });
  }

  // --- ordering -------------------------------------------------------------

  /** Position for a new task at the bottom of a column. */
  private async bottomPosition(column: ColumnScope): Promise<number> {
    const last = await this.prisma.task.findFirst({
      where: column,
      orderBy: { position: 'desc' },
      select: { position: true },
    });
    return (last?.position ?? 0) + POSITION_GAP;
  }

  /**
   * Midpoint between the anchor (`afterTaskId`, or the top of the column) and
   * the task below it. Renumbers the column first if that gap is too small.
   */
  private async positionAfter(
    column: ColumnScope,
    movingTaskId: string,
    afterTaskId: string | null,
    renumbered = false,
  ): Promise<number> {
    // The column without the moving task itself.
    const siblings: Prisma.TaskWhereInput = {
      ...column,
      id: { not: movingTaskId },
    };

    let lower: number | null = null;
    if (afterTaskId) {
      // The anchor must be in the target column (same project, parent and status).
      const anchor = await this.prisma.task.findFirst({
        where: { ...siblings, AND: [{ id: afterTaskId }] },
        select: { position: true },
      });
      if (!anchor) {
        throw new BadRequestException(
          'afterTaskId must be a task in the target column',
        );
      }
      lower = anchor.position;
    }

    const next = await this.prisma.task.findFirst({
      where: {
        ...siblings,
        ...(lower !== null && { position: { gt: lower } }),
      },
      orderBy: { position: 'asc' },
      select: { position: true },
    });
    const upper = next?.position ?? null;

    if (lower === null && upper === null) return POSITION_GAP; // empty column
    if (lower === null) return upper! - POSITION_GAP; // top
    if (upper === null) return lower + POSITION_GAP; // bottom

    if (upper - lower < MIN_POSITION_GAP && !renumbered) {
      await this.renumberColumn(siblings);
      return this.positionAfter(column, movingTaskId, afterTaskId, true);
    }
    return (lower + upper) / 2;
  }

  /** Spreads a column back out to 1000, 2000, 3000... keeping its order. */
  private async renumberColumn(where: Prisma.TaskWhereInput): Promise<void> {
    const tasks = await this.prisma.task.findMany({
      where,
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: { id: true },
    });
    await this.prisma.$transaction(
      tasks.map(({ id }, index) =>
        this.prisma.task.update({
          where: { id },
          data: { position: (index + 1) * POSITION_GAP },
        }),
      ),
    );
  }

  // --- checks on ids from the request body ----------------------------------

  /** Prevents assigning someone from another workspace (or a random user id). */
  private async assertWorkspaceMember(
    workspaceId: string,
    userId: string,
  ): Promise<void> {
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      select: { id: true },
    });
    if (!membership) {
      throw new BadRequestException(
        'The assignee must be a member of this workspace',
      );
    }
  }

  /** The parent must be a top-level task of the same project (one level of subtasks). */
  private async assertValidParent(
    projectId: string,
    parentId: string,
  ): Promise<void> {
    const parent = await this.prisma.task.findUnique({
      where: { id: parentId },
      select: { projectId: true, parentId: true },
    });
    if (!parent || parent.projectId !== projectId) {
      throw new BadRequestException(
        'The parent must be a task of the same project',
      );
    }
    if (parent.parentId) {
      throw new BadRequestException('A subtask cannot have subtasks');
    }
  }
}
