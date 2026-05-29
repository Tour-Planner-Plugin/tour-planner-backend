import { IsDateString, IsInt, IsLatitude, IsLongitude, IsOptional, IsString, Min } from 'class-validator';

export class CreateClusterDto {
  @IsString()
  residentLocationName!: string;

  @IsOptional()
  @IsString()
  residentLocationAddress?: string;

  @IsLatitude()
  residentLocationLat!: number;

  @IsLongitude()
  residentLocationLng!: number;

  @IsDateString()
  checkInDateTime!: string;

  // Optional — service computes `checkInDateTime + numDays days` when absent.
  @IsOptional()
  @IsDateString()
  checkOutDateTime?: string;

  @IsInt()
  @Min(1)
  numDays!: number;
}
