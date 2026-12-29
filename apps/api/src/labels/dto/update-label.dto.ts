import { Transform } from 'class-transformer';
import {
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { HEX_COLOR, toLowerCase, trim } from './create-label.dto';

/** Only the fields that are sent change. Both are required in the DB, so null is rejected. */
export class UpdateLabelDto {
  @Transform(trim)
  @ValidateIf((dto: UpdateLabelDto) => dto.name !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  name?: string;

  @Transform(toLowerCase)
  @ValidateIf((dto: UpdateLabelDto) => dto.color !== undefined)
  @IsString()
  @Matches(HEX_COLOR, { message: 'color must be a hex color like #3b82f6' })
  color?: string;
}
