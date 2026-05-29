import { Module } from '@nestjs/common';
import { DestinationsController } from './destinations.controller';
import { DestinationsService } from './destinations.service';
import { PredefinedPlansController } from './predefined-plans.controller';
import { PredefinedPlansService } from './predefined-plans.service';

@Module({
  controllers: [DestinationsController, PredefinedPlansController],
  providers: [DestinationsService, PredefinedPlansService],
  exports: [DestinationsService, PredefinedPlansService],
})
export class CatalogModule {}
