import { Module, forwardRef } from '@nestjs/common';
import { PlansController } from './plans.controller';
import { PlansService } from './plans.service';
import { ClustersController } from './clusters.controller';
import { ClustersService } from './clusters.service';
import { DayPlansController } from './day-plans.controller';
import { DayPlansService } from './day-plans.service';
import { SchedulingModule } from '../scheduling/scheduling.module';
import { MapsModule } from '../maps/maps.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [UsersModule, forwardRef(() => SchedulingModule), MapsModule],
  controllers: [PlansController, ClustersController, DayPlansController],
  providers: [PlansService, ClustersService, DayPlansService],
  exports: [PlansService, ClustersService, DayPlansService],
})
export class PlansModule {}
