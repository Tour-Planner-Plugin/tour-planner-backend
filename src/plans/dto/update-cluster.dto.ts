import { IsDateString, IsInt, IsLatitude, IsLongitude, IsOptional, IsString, Min } from 'class-validator';

export class UpdateClusterDto {
  @IsOptional()
  @IsString()
  residentLocationName?: string;

  @IsOptional()
  @IsString()
  residentLocationAddress?: string;

  @IsOptional()
  @IsLatitude()
  residentLocationLat?: number;

  @IsOptional()
  @IsLongitude()
  residentLocationLng?: number;

  @IsOptional()
  @IsDateString()
  checkInDateTime?: string;

  @IsOptional()
  @IsDateString()
  checkOutDateTime?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  numDays?: number;
}
