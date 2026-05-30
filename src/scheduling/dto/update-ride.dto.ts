import {
  IsDateString,
  IsEnum,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { VehicleTypeDto, PaymentMethodDto } from './create-ride.dto';

export class UpdateRideDto {
  @IsOptional()
  @IsDateString()
  pickupDateTime?: string;

  @IsOptional()
  @IsString()
  pickupLocationName?: string;

  @IsOptional()
  @IsLatitude()
  pickupLat?: number;

  @IsOptional()
  @IsLongitude()
  pickupLng?: number;

  @IsOptional()
  @IsString()
  destinationName?: string;

  @IsOptional()
  @IsLatitude()
  destinationLat?: number;

  @IsOptional()
  @IsLongitude()
  destinationLng?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  spentTimeMinutes?: number;

  @IsOptional()
  @IsEnum(VehicleTypeDto)
  vehicleType?: VehicleTypeDto;

  @IsOptional()
  @IsEnum(PaymentMethodDto)
  paymentMethod?: PaymentMethodDto;

  @IsOptional()
  @IsUUID()
  destinationCatalogId?: string;
}
