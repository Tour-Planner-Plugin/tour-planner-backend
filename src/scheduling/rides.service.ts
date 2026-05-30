import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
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
        vehicleType: body.vehicleType ?? 'CAR',
        paymentMethod: body.paymentMethod ?? 'CASH',
        travelDistanceKm: 0,
        travelDurationMinutes: 0,
        priceLkr: 0,
      },
    });

    await this.scheduler.recompute(day.cluster.planId);
    return ride;
  }

  async update(id: string, body: UpdateRideDto) {
    const ride = await this.prisma.scheduledRide.findUnique({ where: { id } });
    if (!ride) throw new NotFoundException(`Ride ${id} not found`);
    if (ride.rideType !== 'INTRA_DAY') {
      throw new BadRequestException(
        'META_RIDE_DIRECT_EDIT: meta-rides are managed via plan / cluster updates, not directly',
      );
    }

    const updated = await this.prisma.scheduledRide.update({
      where: { id },
      data: {
        ...(body.pickupDateTime !== undefined && {
          pickupDateTime: new Date(body.pickupDateTime),
        }),
        ...(body.pickupLocationName !== undefined && {
          pickupLocationName: body.pickupLocationName,
        }),
        ...(body.pickupLat !== undefined && { pickupLat: body.pickupLat }),
        ...(body.pickupLng !== undefined && { pickupLng: body.pickupLng }),
        ...(body.destinationName !== undefined && { destinationName: body.destinationName }),
        ...(body.destinationLat !== undefined && { destinationLat: body.destinationLat }),
        ...(body.destinationLng !== undefined && { destinationLng: body.destinationLng }),
        ...(body.spentTimeMinutes !== undefined && {
          spentTimeMinutes: body.spentTimeMinutes,
        }),
        ...(body.vehicleType !== undefined && { vehicleType: body.vehicleType }),
        ...(body.paymentMethod !== undefined && { paymentMethod: body.paymentMethod }),
        ...(body.destinationCatalogId !== undefined && {
          destinationCatalogId: body.destinationCatalogId,
        }),
      },
    });

    await this.scheduler.recompute(ride.planId);
    return updated;
  }

  async remove(id: string) {
    const ride = await this.prisma.scheduledRide.findUnique({ where: { id } });
    if (!ride) throw new NotFoundException(`Ride ${id} not found`);
    if (ride.rideType !== 'INTRA_DAY') {
      throw new BadRequestException(
        'META_RIDE_DIRECT_EDIT: meta-rides are managed via plan / cluster updates, not directly',
      );
    }
    await this.prisma.scheduledRide.delete({ where: { id } });
    // Resequence subsequent rides in the same day so sequenceInDay stays contiguous.
    if (ride.dayPlanId) {
      const remaining = await this.prisma.scheduledRide.findMany({
        where: { dayPlanId: ride.dayPlanId },
        orderBy: { sequenceInDay: 'asc' },
        select: { id: true },
      });
      await this.prisma.$transaction(
        remaining.map((r, idx) =>
          this.prisma.scheduledRide.update({
            where: { id: r.id },
            data: { sequenceInDay: idx + 1 },
          }),
        ),
      );
    }
    await this.scheduler.recompute(ride.planId);
    return { id };
  }

  // Reorder is the only ride op still owned by Module 4 (needs scheduler cascade).
  async reorderDay(_planId: string, _body: ReorderRidesDto) {
    throw new NotFoundException('Ride reorder is owned by Module 4 and not implemented yet');
  }
}
