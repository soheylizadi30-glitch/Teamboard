import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { TaskStatus } from '../../generated/prisma/client';

/**
 * Where a card was dropped. The client names the neighbour, not a number:
 * the server computes the position, so it stays the only source of truth.
 */
export class MoveTaskDto {
  /** Target column. */
  @IsEnum(TaskStatus)
  status: TaskStatus;

  /** The task that ends up directly above. Omitted or null: top of the column. */
  @IsOptional()
  @IsUUID()
  afterTaskId?: string | null;
}
