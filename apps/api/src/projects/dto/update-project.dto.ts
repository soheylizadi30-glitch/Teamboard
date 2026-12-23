import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Every field is optional; only the ones sent are changed. */
export class UpdateProjectDto {
  // Checked whenever present, so `"name": null` is rejected (name is required in the DB).
  @Transform(trim)
  @ValidateIf((dto: UpdateProjectDto) => dto.name !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  // `null` clears the description.
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;
}
