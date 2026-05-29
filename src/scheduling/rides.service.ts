import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from './scheduler.service';
import { CreateRideDto } from './dto/create-ride.dto';
import { UpdateRideDto } from './dto/update-ride.dto';
import { ReorderRidesDto } from './dto/reorder-rides.dto';

@Injectable()
export class RidesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduler: SchedulerService,
  ) {}

  // Module 3 pulls this forward from Module 4 so the Day Plan UI can add rides.
  // Distance / duration / price stay at 0 until Module 4 wires Maps + Pricing.
  async create(dayPlanId: string, body: CreateRideDto) {
    const day = await this.prisma.dayPlan.findUnique({
      where: { id: dayPlanId },
      include: { cluster: true },
    });
    if (!day) throw new NotFoundException(`Day plan ${dayPlanId} not found`);

    const existing = await this.prisma.scheduledRide.count({ where: { dayPlanId } });

    const ride = await this.prisma.scheduledRide.create({
      data: {
        planId: day.cluster.planId,
        rideType: 'INTRA_DAY',
        dayPlanId,
        sequenceInDay: existing + 1,
        pickupDateTime: new Date(body.pickupDateTime),
        pickupLocationName: body.pickupLocationName,
        pickupLat: body.pickupLat,
        pickupLng: body.pickupLng,
        destinationName: body.destinationName,
        destinationLat: body.destinationLat,
        destinationLng: body.destinationLng,
        spentTimeMinutes: body.spentTimeMinutes,
        destinationCatalogId: body.destinationCatalogId,
        travelDistanceKm: 0,
        travelDurationMinutes: 0,
        priceLkr: 0,
      },
    });

    await this.scheduler.recompute(day.cluster.planId);
    return ride;
  }

  // The rest stay stubbed until Module 4 lands.
  async update(_id: string, _body: UpdateRideDto) {
    throw new NotFoundException('Ride update is owned by Module 4 and not implemented yet');
  }

  async remove(_id: string) {
    throw new NotFoundException('Ride delete is owned by Module 4 and not implemented yet');
  }

  async reorderDay(_planId: string, _body: ReorderRidesDto) {
    throw new NotFoundException('Ride reorder is owned by Module 4 and not implemented yet');
  }
}
