import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class ListPredefinedPlansQueryDto extends PaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  totalDays?: number;

  @IsOptional()
  @IsString()
  baseHotelCity?: string;

  /** Single tag — match if `tags` array contains it. Multi-tag is a follow-up. */
  @IsOptional()
  @IsString()
  tag?: string;
}
