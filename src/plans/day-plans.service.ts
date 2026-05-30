import { BadRequestException, Inject, Injectable, Logger, NotFoundException, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from '../scheduling/scheduler.service';
import { PricingService } from '../scheduling/pricing.service';
import { MapsService } from '../maps/maps.service';
import { CreateDayPlanDto, DayEndTypeDto } from './dto/create-day-plan.dto';
import { UpdateDayPlanDto } from './dto/update-day-plan.dto';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class DayPlansService {
  private readonly logger = new Logger(DayPlansService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => SchedulerService))
    private readonly scheduler: SchedulerService,
    @Inject(forwardRef(() => PricingService))
    private readonly pricing: PricingService,
    private readonly maps: MapsService,
  ) {}

  private async recomputeBoth(planId: string) {
    await this.scheduler.recompute(planId);
    await this.pricing.recompute(planId);
  }

  async create(clusterId: string, body: CreateDayPlanDto) {
    const cluster = await this.prisma.cluster.findUnique({
      where: { id: clusterId },
      include: { dayPlans: true },
    });
    if (!cluster) throw new NotFoundException(`Cluster ${clusterId} not found`);

    const existingCount = cluster.dayPlans.length;
    // Cluster duration is capped by `numDays`; the user can't add more days than they paid for.
    if (existingCount >= cluster.numDays) {
      throw new BadRequestException(
        `Cluster only allows ${cluster.numDays} day(s); ${existingCount} already added`,
      );
    }
    const dayIndex = existingCount + 1;

    // Default date = cluster.checkInDateTime + existingCount days (date portion).
    const fallbackDate = new Date(cluster.checkInDateTime.getTime() + existingCount * DAY_MS);
    const date = body.date ? new Date(body.date) : fallbackDate;

    // Default startTime = 09:00 Asia/Colombo on `date`, stored as UTC.
    // Asia/Colombo is UTC+05:30 → 09:00 local == 03:30 UTC.
    const startTime = body.startTime
      ? new Date(body.startTime)
      : new Date(
          Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 3, 30, 0),
        );

    const dayPlan = await this.prisma.dayPlan.create({
      data: {
        clusterId,
        dayIndex,
        date,
        startTime,
        endType: body.endType ?? DayEndTypeDto.RETURN_TO_RESIDENT,
      },
    });

    // If this is day 1 of a non-first cluster AND the previous cluster's last
    // day didn't transit to here, auto-create a transit ride from previous
    // residence → current residence as the first ride of this new day.
    if (dayIndex === 1 && cluster.sequenceOrder > 1) {
      const prevCluster = await this.prisma.cluster.findFirst({
        where: { planId: cluster.planId, sequenceOrder: cluster.sequenceOrder - 1 },
      });
      if (prevCluster) {
        const prevLastDay = await this.prisma.dayPlan.findFirst({
          where: { clusterId: prevCluster.id },
          orderBy: { dayIndex: 'desc' },
        });
        const prevHasTransit = prevLastDay?.endType === 'TRANSITION_TO_NEXT_CLUSTER';
        if (!prevHasTransit) {
          let travelDistanceKm = 0;
          let travelDurationMinutes = 0;
          try {
            const d = await this.maps.distance({
              originLat: prevCluster.residentLocationLat,
              originLng: prevCluster.residentLocationLng,
              destLat: cluster.residentLocationLat,
              destLng: cluster.residentLocationLng,
            });
            travelDistanceKm = d.distanceKm;
            travelDurationMinutes = d.durationMinutes;
          } catch (e: unknown) {
            const message = e instanceof Error ? e.message : String(e);
            this.logger.warn(`Maps distance failed for auto-transit ride; storing 0/0. ${message}`);
          }
          await this.prisma.scheduledRide.create({
            data: {
              planId: cluster.planId,
              rideType: 'INTRA_DAY',
              dayPlanId: dayPlan.id,
              sequenceInDay: 1,
              pickupDateTime: startTime,
              pickupLocationName: prevCluster.residentLocationName,
              pickupLat: prevCluster.residentLocationLat,
              pickupLng: prevCluster.residentLocationLng,
              destinationName: cluster.residentLocationName,
              destinationLat: cluster.residentLocationLat,
              destinationLng: cluster.residentLocationLng,
              spentTimeMinutes: 0,
              vehicleType: 'CAR',
              paymentMethod: 'CASH',
              travelDistanceKm,
              travelDurationMinutes,
              priceLkr: 0,
            },
          });
        }
      }
    }

    await this.recomputeBoth(cluster.planId);
    return dayPlan;
  }

  async update(id: string, body: UpdateDayPlanDto) {
    const day = await this.prisma.dayPlan.findUnique({
      where: { id },
      include: { cluster: true },
    });
    if (!day) throw new NotFoundException(`Day plan ${id} not found`);

    const updated = await this.prisma.dayPlan.update({
      where: { id },
      data: {
        ...(body.date !== undefined && { date: new Date(body.date) }),
        ...(body.startTime !== undefined && { startTime: new Date(body.startTime) }),
        ...(body.endType !== undefined && { endType: body.endType }),
      },
    });

    await this.recomputeBoth(day.cluster.planId);
    return updated;
  }

  async remove(id: string) {
    const day = await this.prisma.dayPlan.findUnique({
      where: { id },
      include: { cluster: true },
    });
    if (!day) throw new NotFoundException(`Day plan ${id} not found`);
    await this.prisma.dayPlan.delete({ where: { id } });
    await this.recomputeBoth(day.cluster.planId);
    return { id };
  }
}
