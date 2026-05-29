import { IsDateString, IsInt, IsLatitude, IsLongitude, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class CreateRideDto {
  @IsDateString()
  pickupDateTime!: string;

  @IsString()
  pickupLocationName!: string;

  @IsLatitude()
  pickupLat!: number;

  @IsLongitude()
  pickupLng!: number;

  @IsString()
  destinationName!: string;

  @IsLatitude()
  destinationLat!: number;

  @IsLongitude()
  destinationLng!: number;

  @IsInt()
  @Min(0)
  spentTimeMinutes!: number;

  @IsOptional()
  @IsUUID()
  destinationCatalogId?: string;
}
