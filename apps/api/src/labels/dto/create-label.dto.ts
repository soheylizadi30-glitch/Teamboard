import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export const HEX_COLOR = /^#[0-9a-f]{6}$/;

export const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** "#3B82F6" and "#3b82f6" are stored the same way. */
export const toLowerCase = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class CreateLabelDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  name: string;

  @Transform(toLowerCase)
  @IsString()
  @Matches(HEX_COLOR, { message: 'color must be a hex color like #3b82f6' })
  color: string;
}
