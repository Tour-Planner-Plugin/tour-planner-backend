import { Module, forwardRef } from '@nestjs/common';
import { DestinationsController } from './destinations.controller';
import { DestinationsService } from './destinations.service';
import { PredefinedPlansController } from './predefined-plans.controller';
import { PredefinedPlansService } from './predefined-plans.service';
import { UsersModule } from '../users/users.module';
import { SchedulingModule } from '../scheduling/scheduling.module';
import { MapsModule } from '../maps/maps.module';

@Module({
  imports: [UsersModule, forwardRef(() => SchedulingModule), MapsModule],
  controllers: [DestinationsController, PredefinedPlansController],
  providers: [DestinationsService, PredefinedPlansService],
  exports: [DestinationsService, PredefinedPlansService],
})
export class CatalogModule {}
