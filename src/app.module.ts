import { Module } from '@nestjs/common';
import { ConfigModule } from './common/config/config.module';
import { PrismaModule } from './common/prisma/prisma.module';
import { MapsModule } from './maps/maps.module';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    MapsModule,
  ],
})
export class AppModule {}
