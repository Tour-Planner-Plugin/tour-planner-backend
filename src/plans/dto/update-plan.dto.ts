import { PartialType } from '@nestjs/mapped-types';
import {
  IsBoolean,
  IsEnum,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';
import { CreatePlanDto } from './create-plan.dto';
import { PaymentMethodDto, VehicleTypeDto } from '../../scheduling/dto/create-ride.dto';

// Inherits all CreatePlanDto fields as optional, plus the meta-ride overrides
// and vehicle/payment config that drive the arrival / departure ride cards.
//
// `null` for the override fields means "clear it" (i.e. skip-residence toggled
// off); omitting the field means "leave unchanged".
export class UpdatePlanDto extends PartialType(CreatePlanDto) {
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  arrivalDestinationOverrideName?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  arrivalDestinationOverrideAddress?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsLatitude()
  arrivalDestinationOverrideLat?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsLongitude()
  arrivalDestinationOverrideLng?: number | null;

  @IsOptional()
  @IsEnum(VehicleTypeDto)
  arrivalVehicleType?: VehicleTypeDto;

  @IsOptional()
  @IsEnum(PaymentMethodDto)
  arrivalPaymentMethod?: PaymentMethodDto;

  @IsOptional()
  @IsBoolean()
  arrivalRideDisabled?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  departurePickupOverrideName?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  departurePickupOverrideAddress?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsLatitude()
  departurePickupOverrideLat?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsLongitude()
  departurePickupOverrideLng?: number | null;

  @IsOptional()
  @IsEnum(VehicleTypeDto)
  departureVehicleType?: VehicleTypeDto;

  @IsOptional()
  @IsEnum(PaymentMethodDto)
  departurePaymentMethod?: PaymentMethodDto;

  @IsOptional()
  @IsBoolean()
  departureRideDisabled?: boolean;
}
