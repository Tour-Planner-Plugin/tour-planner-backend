import { IsDateString, IsEnum, IsOptional } from 'class-validator';

export enum DayEndTypeDto {
  RETURN_TO_RESIDENT = 'RETURN_TO_RESIDENT',
  TRANSITION_TO_NEXT_CLUSTER = 'TRANSITION_TO_NEXT_CLUSTER',
}

export class CreateDayPlanDto {
  // Optional — service defaults to cluster.checkInDateTime + (existing days) days.
  @IsOptional()
  @IsDateString()
  date?: string;

  // Optional — service defaults to 09:00 Asia/Colombo on `date`.
  @IsOptional()
  @IsDateString()
  startTime?: string;

  @IsOptional()
  @IsEnum(DayEndTypeDto)
  endType?: DayEndTypeDto;
}
