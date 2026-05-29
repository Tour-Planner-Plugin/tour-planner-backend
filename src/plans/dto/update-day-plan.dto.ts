import { PartialType } from '@nestjs/mapped-types';
import { CreateDayPlanDto } from './create-day-plan.dto';

export class UpdateDayPlanDto extends PartialType(CreateDayPlanDto) {}
