import { IsDateString, IsEnum, IsOptional } from 'class-validator';
import { DayEndTypeDto } from './create-day-plan.dto';

export class UpdateDayPlanDto {
  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @IsDateString()
  startTime?: string;

  @IsOptional()
  @IsEnum(DayEndTypeDto)
  endType?: DayEndTypeDto;
}
