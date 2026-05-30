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

export enum VehicleTypeDto {
  TUK = 'TUK',
  BIKE = 'BIKE',
  FLEX = 'FLEX',
  MINI = 'MINI',
  CAR = 'CAR',
  MINIVAN = 'MINIVAN',
  VAN = 'VAN',
}

export enum PaymentMethodDto {
  CASH = 'CASH',
  CARD = 'CARD',
  PROMO = 'PROMO',
}

export class CreateRideDto {
  @IsDateString()
  pickupDateTime!: string;

  @IsString()
  pickupLocationName!: string;

  @IsOptional()
  @IsString()
  pickupLocationAddress?: string;

  @IsLatitude()
  pickupLat!: number;

  @IsLongitude()
  pickupLng!: number;

  @IsString()
  destinationName!: string;

  @IsOptional()
  @IsString()
  destinationAddress?: string;

  @IsLatitude()
  destinationLat!: number;

  @IsLongitude()
  destinationLng!: number;

  @IsInt()
  @Min(0)
  spentTimeMinutes!: number;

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
