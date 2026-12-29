import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TaskStatus } from '../../generated/prisma/client';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// No projectId (it comes from the URL) and no position (the server appends the
// task to the bottom of its column).
export class CreateTaskDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  description?: string;

  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  /** ISO 8601 date, e.g. "2027-01-15" or "2027-01-15T17:00:00Z". */
  @IsOptional()
  @IsISO8601({ strict: true })
  dueDate?: string;

  /** Must be a member of the project's workspace (checked in the service). */
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  /** Makes this a subtask. The parent must be a top-level task of the same project. */
  @IsOptional()
  @IsUUID()
  parentId?: string;
}
