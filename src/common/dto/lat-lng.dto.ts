import { IsLatitude, IsLongitude } from 'class-validator';

export class LatLngDto {
  @IsLatitude()
  lat!: number;

  @IsLongitude()
  lng!: number;
}
