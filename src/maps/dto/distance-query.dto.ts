import { IsLatitude, IsLongitude } from 'class-validator';

export class DistanceQueryDto {
  @IsLatitude()
  originLat!: number;

  @IsLongitude()
  originLng!: number;

  @IsLatitude()
  destLat!: number;

  @IsLongitude()
  destLng!: number;
}
