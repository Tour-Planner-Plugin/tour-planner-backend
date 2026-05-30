import { IsDateString, IsLatitude, IsLongitude, IsOptional, IsString } from 'class-validator';

export class CreatePlanDto {
  @IsString()
  title!: string;

  @IsDateString()
  arrivalDateTime!: string;

  @IsString()
  arrivalLocationName!: string;

  @IsOptional()
  @IsString()
  arrivalLocationAddress?: string;

  @IsLatitude()
  arrivalLocationLat!: number;

  @IsLongitude()
  arrivalLocationLng!: number;

  @IsDateString()
  departureDateTime!: string;

  @IsString()
  departureLocationName!: string;

  @IsOptional()
  @IsString()
  departureLocationAddress?: string;

  @IsLatitude()
  departureLocationLat!: number;

  @IsLongitude()
  departureLocationLng!: number;
}
