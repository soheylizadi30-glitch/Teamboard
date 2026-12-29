import { Transform } from 'class-transformer';
import {
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Only the fields that are sent change; `null` clears an optional field.
 * Status and order are not here: they change through POST /tasks/:taskId/move.
 */
export class UpdateTaskDto {
  // Checked whenever present, so `"title": null` is rejected.
  @Transform(trim)
  @ValidateIf((dto: UpdateTaskDto) => dto.title !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  description?: string | null;

  @IsOptional()
  @IsISO8601({ strict: true })
  dueDate?: string | null;

  /** `null` unassigns the task. */
  @IsOptional()
  @IsUUID()
  assigneeId?: string | null;
}
