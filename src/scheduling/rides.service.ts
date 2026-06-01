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
  // When the day already has a "closing" ride (return-to-residence or transit
  // to the next cluster), we keep it last by inserting the new ride into its
  // slot and shifting the closing ride down + repointing its pickup at the
  // new destination. The frontend treats the closing ride as a separate UI
  // element (rendered below the Add destination button).
  async create(dayPlanId: string, body: CreateRideDto) {
    const day = await this.prisma.dayPlan.findUnique({
      where: { id: dayPlanId },
      include: {
        cluster: {
          include: {
            plan: {
              include: {
                clusters: { orderBy: { sequenceOrder: 'asc' } },
              },
            },
          },
        },
      },
    });
    if (!day) throw new NotFoundException(`Day plan ${dayPlanId} not found`);

    const existingRides = await this.prisma.scheduledRide.findMany({
      where: { dayPlanId },
      orderBy: { sequenceInDay: 'asc' },
    });
    const lastRide = existingRides[existingRides.length - 1];

    // Where does the day "close"? Cluster residence for RETURN_TO_RESIDENT,
    // next cluster's residence for TRANSITION_TO_NEXT_CLUSTER.
    const closingTarget = (() => {
      if (day.endType === 'RETURN_TO_RESIDENT') {
        return {
          lat: day.cluster.residentLocationLat,
          lng: day.cluster.residentLocationLng,
        };
      }
      const sortedClusters = day.cluster.plan.clusters;
      const idx = sortedClusters.findIndex((c) => c.id === day.clusterId);
      const next = idx >= 0 && idx < sortedClusters.length - 1 ? sortedClusters[idx + 1] : null;
      return next
        ? { lat: next.residentLocationLat, lng: next.residentLocationLng }
        : null;
    })();
    const isAtClosingTarget = (lat: number, lng: number) =>
      !!closingTarget &&
      Math.abs(lat - closingTarget.lat) < 1e-6 &&
      Math.abs(lng - closingTarget.lng) < 1e-6;
    const lastIsClosing =
      !!lastRide && isAtClosingTarget(lastRide.destinationLat, lastRide.destinationLng);

    const { travelDistanceKm, travelDurationMinutes } = await this.safeDistance(
      body.pickupLat,
      body.pickupLng,
      body.destinationLat,
      body.destinationLng,
    );

    if (lastIsClosing && lastRide) {
      // Insert new ride at the closing's slot; bump closing down + repoint
      // its pickup at the new destination so the chain stays valid.
      const newRideSeq = lastRide.sequenceInDay ?? existingRides.length;
      const newRidePickupMs = new Date(body.pickupDateTime).getTime();
      const closingTravel = await this.safeDistance(
        body.destinationLat,
        body.destinationLng,
        lastRide.destinationLat,
        lastRide.destinationLng,
      );
      const closingPickupMs =
        newRidePickupMs +
        travelDurationMinutes * 60_000 +
        body.spentTimeMinutes * 60_000;

      const ride = await this.prisma.$transaction(async (tx) => {
        // Temporarily move closing out of the way to avoid any future unique
        // collisions on (dayPlanId, sequenceInDay) — currently just an index,
        // but cheap insurance.
        await tx.scheduledRide.update({
          where: { id: lastRide.id },
          data: { sequenceInDay: -1 },
        });
        const created = await tx.scheduledRide.create({
          data: {
            planId: day.cluster.planId,
            rideType: 'INTRA_DAY',
            dayPlanId,
            sequenceInDay: newRideSeq,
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
        await tx.scheduledRide.update({
          where: { id: lastRide.id },
          data: {
            sequenceInDay: newRideSeq + 1,
            pickupLocationName: body.destinationName,
            pickupLocationAddress: body.destinationAddress ?? null,
            pickupLat: body.destinationLat,
            pickupLng: body.destinationLng,
            pickupDateTime: new Date(closingPickupMs),
            travelDistanceKm: closingTravel.travelDistanceKm,
            travelDurationMinutes: closingTravel.travelDurationMinutes,
          },
        });
        return created;
      });

      await this.scheduler.recompute(day.cluster.planId);
      await this.pricing.recompute(day.cluster.planId);
      return ride;
    }

    // No closing ride — append at the end as before.
    const ride = await this.prisma.scheduledRide.create({
      data: {
        planId: day.cluster.planId,
        rideType: 'INTRA_DAY',
        dayPlanId,
        sequenceInDay: existingRides.length + 1,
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
