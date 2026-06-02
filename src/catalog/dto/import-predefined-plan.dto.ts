import { IsDateString, IsOptional, IsString } from 'class-validator';

/**
 * Import collects only the trip dates — arrival/departure location defaults to
 * Bandaranaike International Airport (Katunayake) since the PoC is LK-only.
 * The user can edit any of these once the plan exists via PATCH /plans/:id.
 */
export class ImportPredefinedPlanDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsDateString()
  arrivalDateTime!: string;

  @IsDateString()
  departureDateTime!: string;
}
