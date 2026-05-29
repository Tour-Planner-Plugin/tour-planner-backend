import { Module } from '@nestjs/common';
import { DestinationsController } from './destinations.controller';
import { DestinationsService } from './destinations.service';
import { PredefinedPlansController } from './predefined-plans.controller';
import { PredefinedPlansService } from './predefined-plans.service';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [UsersModule],
  controllers: [DestinationsController, PredefinedPlansController],
  providers: [DestinationsService, PredefinedPlansService],
  exports: [DestinationsService, PredefinedPlansService],
})
export class CatalogModule {}
