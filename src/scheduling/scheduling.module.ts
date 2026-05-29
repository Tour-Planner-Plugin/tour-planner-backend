import { Module, forwardRef } from '@nestjs/common';
import { RidesController } from './rides.controller';
import { RidesService } from './rides.service';
import { SchedulerService } from './scheduler.service';
import { PricingService } from './pricing.service';
import { HandoffService, PickMeHandoffStubController } from './handoff.service';
import { MapsModule } from '../maps/maps.module';

@Module({
  imports: [forwardRef(() => MapsModule)],
  controllers: [RidesController, PickMeHandoffStubController],
  providers: [RidesService, SchedulerService, PricingService, HandoffService],
  exports: [SchedulerService, PricingService, HandoffService],
})
export class SchedulingModule {}
