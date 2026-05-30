import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from './scheduler.service';
import { PricingService } from './pricing.service';
import { HandoffService } from './handoff.service';
import { MapsService } from '../maps/maps.service';
import { CreateRideDto } from './dto/create-ride.dto';
import { UpdateRideDto } from './dto/update-ride.dto';
import { ReorderRidesDto } from './dto/reorder-rides.dto';

@Injectable()
export class RidesService {
  private readonly logger = new Logger(RidesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduler: SchedulerService,
    private readonly pricing: PricingService,
    private readonly handoff: HandoffService,
    private readonly maps: MapsService,
  ) {}

  private async safeDistance(
    originLat: number,
    originLng: number,
    destLat: number,
    destLng: number,
  ): Promise<{ travelDistanceKm: number; travelDurationMinutes: number }> {
    try {
      const d = await this.maps.distance({ originLat, originLng, destLat, destLng });
      return { travelDistanceKm: d.distanceKm, travelDurationMinutes: d.durationMinutes };
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      this.logger.warn(`Maps distance failed; storing 0/0. ${message}`);
      return { travelDistanceKm: 0, travelDurationMinutes: 0 };
    }
  }

  // Module 3 pulls this forward from Module 4 so the Day Plan UI can add rides.
  // Distance / duration / price stay at 0 until Module 4 wires Maps + Pricing.
  async create(dayPlanId: string, body: CreateRideDto) {
    const day = await this.prisma.dayPlan.findUnique({
      where: { id: dayPlanId },
      include: { cluster: true },
    });
    if (!day) throw new NotFoundException(`Day plan ${dayPlanId} not found`);

    const existing = await this.prisma.scheduledRide.count({ where: { dayPlanId } });

    const { travelDistanceKm, travelDurationMinutes } = await this.safeDistance(
      body.pickupLat,
      body.pickupLng,
      body.destinationLat,
      body.destinationLng,
    );

    const ride = await this.prisma.scheduledRide.create({
      data: {
        planId: day.cluster.planId,
        rideType: 'INTRA_DAY',
        dayPlanId,
        sequenceInDay: existing + 1,
        pickupDateTime: new Date(body.pickupDateTime),
        pickupLocationName: body.pickupLocationName,
        pickupLocationAddress: body.pickupLocationAddress ?? null,
        pickupLat: body.pickupLat,
        pickupLng: body.pickupLng,
        destinationName: body.destinationName,
        destinationAddress: body.destinationAddress ?? null,
        destinationLat: body.destinationLat,
        destinationLng: body.destinationLng,
        spentTimeMinutes: body.spentTimeMinutes,
        destinationCatalogId: body.destinationCatalogId,
        vehicleType: body.vehicleType ?? 'CAR',
        paymentMethod: body.paymentMethod ?? 'CASH',
        travelDistanceKm,
        travelDurationMinutes,
        priceLkr: 0,
      },
    });

    await this.scheduler.recompute(day.cluster.planId);
    await this.pricing.recompute(day.cluster.planId);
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

    // Recompute distance only when any of the 4 coord fields actually changes.
    const nextPickupLat = body.pickupLat ?? ride.pickupLat;
    const nextPickupLng = body.pickupLng ?? ride.pickupLng;
    const nextDestLat = body.destinationLat ?? ride.destinationLat;
    const nextDestLng = body.destinationLng ?? ride.destinationLng;
    const coordsChanged =
      nextPickupLat !== ride.pickupLat ||
      nextPickupLng !== ride.pickupLng ||
      nextDestLat !== ride.destinationLat ||
      nextDestLng !== ride.destinationLng;
    const travel = coordsChanged
      ? await this.safeDistance(nextPickupLat, nextPickupLng, nextDestLat, nextDestLng)
      : null;

    const updated = await this.prisma.scheduledRide.update({
      where: { id },
      data: {
        ...(body.pickupDateTime !== undefined && {
          pickupDateTime: new Date(body.pickupDateTime),
        }),
        ...(body.pickupLocationName !== undefined && {
          pickupLocationName: body.pickupLocationName,
        }),
        ...(body.pickupLocationAddress !== undefined && {
          pickupLocationAddress: body.pickupLocationAddress,
        }),
        ...(body.pickupLat !== undefined && { pickupLat: body.pickupLat }),
        ...(body.pickupLng !== undefined && { pickupLng: body.pickupLng }),
        ...(body.destinationName !== undefined && { destinationName: body.destinationName }),
        ...(body.destinationAddress !== undefined && {
          destinationAddress: body.destinationAddress,
        }),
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
        ...(travel && {
          travelDistanceKm: travel.travelDistanceKm,
          travelDurationMinutes: travel.travelDurationMinutes,
        }),
      },
    });

    await this.scheduler.recompute(ride.planId);
    await this.pricing.recompute(ride.planId);

    // If the plan is already dispatched, push the edit to the mock endpoint.
    const planStatus = await this.prisma.plan.findUnique({
      where: { id: ride.planId },
      select: { status: true },
    });
    if (planStatus?.status === 'ACTIVE') {
      await this.handoff.dispatchSingle(id, 'UPDATE');
    }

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

    // If the plan is already dispatched, cancel the ride with the receiver
    // BEFORE deleting so the body still has the ride data to send.
    const planStatus = await this.prisma.plan.findUnique({
      where: { id: ride.planId },
      select: { status: true },
    });
    if (planStatus?.status === 'ACTIVE') {
      await this.handoff.dispatchSingle(id, 'CANCEL');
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
    await this.pricing.recompute(ride.planId);
    return { id };
  }

  // Reorder is the only ride op still owned by Module 4 (needs scheduler cascade).
  async reorderDay(_planId: string, _body: ReorderRidesDto) {
    throw new NotFoundException('Ride reorder is owned by Module 4 and not implemented yet');
  }
}
