import { BadRequestException, Inject, Injectable, NotFoundException, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from './scheduler.service';
import { MapsService } from '../maps/maps.service';
import { PricingService } from './pricing.service';
import { CreateRideDto } from './dto/create-ride.dto';
import { UpdateRideDto } from './dto/update-ride.dto';
import { ReorderRidesDto } from './dto/reorder-rides.dto';

@Injectable()
export class RidesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduler: SchedulerService,
    @Inject(forwardRef(() => MapsService))
    private readonly maps: MapsService,
    private readonly pricing: PricingService,
  ) {}

  async create(dayId: string, body: CreateRideDto) {
    const day = await this.prisma.dayPlan.findUnique({
      where: { id: dayId },
      include: {
        cluster: true,
        rides: { where: { rideType: 'INTRA_DAY' }, orderBy: { sequenceInDay: 'asc' } },
      },
    });
    if (!day) throw new NotFoundException(`Day plan ${dayId} not found`);

    const sequenceInDay = day.rides.length + 1;

    // Fetch travel data from Maps so pricing is correct from the start.
    let travelDistanceKm = 0;
    let travelDurationMinutes = 0;
    try {
      const dist = await this.maps.distance({
        originLat: body.pickupLat,
        originLng: body.pickupLng,
        destLat: body.destinationLat,
        destLng: body.destinationLng,
      });
      travelDistanceKm = dist.distanceKm;
      travelDurationMinutes = dist.durationMinutes;
    } catch {
      // Scheduler.recompute will retry on next write.
    }

    const priceLkr = this.pricing.computeRidePriceLkr(travelDistanceKm);

    const ride = await this.prisma.scheduledRide.create({
      data: {
        planId: day.cluster.planId,
        rideType: 'INTRA_DAY',
        dayPlanId: dayId,
        sequenceInDay,
        pickupDateTime: new Date(body.pickupDateTime),
        pickupLocationName: body.pickupLocationName,
        pickupLat: body.pickupLat,
        pickupLng: body.pickupLng,
        destinationName: body.destinationName,
        destinationLat: body.destinationLat,
        destinationLng: body.destinationLng,
        spentTimeMinutes: body.spentTimeMinutes,
        travelDistanceKm,
        travelDurationMinutes,
        priceLkr,
        ...(body.destinationCatalogId && { destinationCatalogId: body.destinationCatalogId }),
      },
    });

    await this.scheduler.recompute(day.cluster.planId);
    return ride;
  }

  async update(id: string, body: UpdateRideDto) {
    const ride = await this.prisma.scheduledRide.findUnique({
      where: { id },
      include: { dayPlan: { include: { cluster: true } } },
    });
    if (!ride) throw new NotFoundException(`Ride ${id} not found`);
    if (ride.rideType !== 'INTRA_DAY') {
      throw new BadRequestException('Meta-rides cannot be edited directly');
    }

    const coordsChanged =
      (body.destinationLat !== undefined && body.destinationLat !== ride.destinationLat) ||
      (body.destinationLng !== undefined && body.destinationLng !== ride.destinationLng) ||
      (body.pickupLat !== undefined && body.pickupLat !== ride.pickupLat) ||
      (body.pickupLng !== undefined && body.pickupLng !== ride.pickupLng);

    let travelDistanceKm = ride.travelDistanceKm;
    let travelDurationMinutes = ride.travelDurationMinutes;
    if (coordsChanged) {
      try {
        const dist = await this.maps.distance({
          originLat: body.pickupLat ?? ride.pickupLat,
          originLng: body.pickupLng ?? ride.pickupLng,
          destLat: body.destinationLat ?? ride.destinationLat,
          destLng: body.destinationLng ?? ride.destinationLng,
        });
        travelDistanceKm = dist.distanceKm;
        travelDurationMinutes = dist.durationMinutes;
      } catch {
        // Scheduler.recompute will retry.
      }
    }

    const updated = await this.prisma.scheduledRide.update({
      where: { id },
      data: {
        ...(body.pickupDateTime && { pickupDateTime: new Date(body.pickupDateTime) }),
        ...(body.pickupLocationName !== undefined && {
          pickupLocationName: body.pickupLocationName,
        }),
        ...(body.pickupLat !== undefined && { pickupLat: body.pickupLat }),
        ...(body.pickupLng !== undefined && { pickupLng: body.pickupLng }),
        ...(body.destinationName !== undefined && { destinationName: body.destinationName }),
        ...(body.destinationLat !== undefined && { destinationLat: body.destinationLat }),
        ...(body.destinationLng !== undefined && { destinationLng: body.destinationLng }),
        ...(body.spentTimeMinutes !== undefined && { spentTimeMinutes: body.spentTimeMinutes }),
        ...(body.destinationCatalogId !== undefined && {
          destinationCatalogId: body.destinationCatalogId,
        }),
        travelDistanceKm,
        travelDurationMinutes,
      },
    });

    const planId = ride.dayPlan?.cluster.planId;
    if (planId) await this.scheduler.recompute(planId);
    return updated;
  }

  async remove(id: string) {
    const ride = await this.prisma.scheduledRide.findUnique({
      where: { id },
      include: { dayPlan: { include: { cluster: true } } },
    });
    if (!ride) throw new NotFoundException(`Ride ${id} not found`);

    const { dayPlanId, dayPlan } = ride;
    await this.prisma.scheduledRide.delete({ where: { id } });

    // Re-sequence remaining rides in the day.
    if (dayPlanId) {
      const remaining = await this.prisma.scheduledRide.findMany({
        where: { dayPlanId, rideType: 'INTRA_DAY' },
        orderBy: { sequenceInDay: 'asc' },
      });
      for (let i = 0; i < remaining.length; i++) {
        await this.prisma.scheduledRide.update({
          where: { id: remaining[i].id },
          data: { sequenceInDay: i + 1 },
        });
      }
    }

    const planId = dayPlan?.cluster.planId;
    if (planId) await this.scheduler.recompute(planId);
  }

  async reorderDay(planId: string, body: ReorderRidesDto) {
    for (let i = 0; i < body.order.length; i++) {
      await this.prisma.scheduledRide.update({
        where: { id: body.order[i] },
        data: { sequenceInDay: i + 1 },
      });
    }
    await this.scheduler.recompute(planId);
  }
}
