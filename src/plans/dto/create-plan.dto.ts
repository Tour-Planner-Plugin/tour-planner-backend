import { IsDateString, IsLatitude, IsLongitude, IsString } from 'class-validator';

export class CreatePlanDto {
  @IsString()
  title!: string;

  @IsDateString()
  arrivalDateTime!: string;

  @IsString()
  arrivalLocationName!: string;

  @IsLatitude()
  arrivalLocationLat!: number;

  @IsLongitude()
  arrivalLocationLng!: number;

  @IsDateString()
  departureDateTime!: string;

  @IsString()
  departureLocationName!: string;

  @IsLatitude()
  departureLocationLat!: number;

  @IsLongitude()
  departureLocationLng!: number;
}
