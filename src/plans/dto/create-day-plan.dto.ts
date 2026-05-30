import { IsDateString, IsEnum, IsOptional } from 'class-validator';

export enum DayEndTypeDto {
  RETURN_TO_RESIDENT = 'RETURN_TO_RESIDENT',
  TRANSITION_TO_NEXT_CLUSTER = 'TRANSITION_TO_NEXT_CLUSTER',
}

export class CreateDayPlanDto {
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
