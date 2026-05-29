import { Module } from '@nestjs/common';
import { ConfigModule } from './common/config/config.module';
import { PrismaModule } from './common/prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { CatalogModule } from './catalog/catalog.module';
import { PlansModule } from './plans/plans.module';
import { SchedulingModule } from './scheduling/scheduling.module';
import { MapsModule } from './maps/maps.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    UsersModule,
    CatalogModule,
    PlansModule,
    SchedulingModule,
    MapsModule,
    HealthModule,
  ],
})
export class AppModule {}
