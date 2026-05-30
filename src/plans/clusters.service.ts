import { BadRequestException, Inject, Injectable, NotFoundException, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from '../scheduling/scheduler.service';
import { PricingService } from '../scheduling/pricing.service';
import { CreateClusterDto } from './dto/create-cluster.dto';
import { UpdateClusterDto } from './dto/update-cluster.dto';
import { ReorderClustersDto } from './dto/reorder-clusters.dto';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ClustersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => SchedulerService))
    private readonly scheduler: SchedulerService,
    @Inject(forwardRef(() => PricingService))
    private readonly pricing: PricingService,
  ) {}

  private async recomputeBoth(planId: string) {
    await this.scheduler.recompute(planId);
    await this.pricing.recompute(planId);
  }

  async create(planId: string, body: CreateClusterDto) {
    const plan = await this.prisma.plan.findUnique({
      where: { id: planId },
      include: { clusters: { select: { numDays: true } } },
    });
    if (!plan) throw new NotFoundException(`Plan ${planId} not found`);

    // The plan window (in days) caps how many cluster-days fit between arrival
    // and departure — total used days + new numDays must not exceed it.
    const planWindowDays = Math.ceil(
      (plan.departureDateTime.getTime() - plan.arrivalDateTime.getTime()) / DAY_MS,
    );
    const usedDays = plan.clusters.reduce((sum, c) => sum + c.numDays, 0);
    if (usedDays + body.numDays > planWindowDays) {
      throw new BadRequestException(
        `Plan window is ${planWindowDays} day(s); ${usedDays} already used, ${planWindowDays - usedDays} remaining`,
      );
    }

    const checkIn = new Date(body.checkInDateTime);
    if (Number.isNaN(checkIn.getTime())) {
      throw new BadRequestException('checkInDateTime is not a valid datetime');
    }
    const checkOut = body.checkOutDateTime
      ? new Date(body.checkOutDateTime)
      : new Date(checkIn.getTime() + body.numDays * DAY_MS);
    if (checkOut <= checkIn) {
      throw new BadRequestException('checkOutDateTime must be after checkInDateTime');
    }

    const aggregate = await this.prisma.cluster.aggregate({
      where: { planId },
      _max: { sequenceOrder: true },
    });
    const nextSequenceOrder = (aggregate._max.sequenceOrder ?? 0) + 1;

    const cluster = await this.prisma.cluster.create({
      data: {
        planId,
        sequenceOrder: nextSequenceOrder,
        residentLocationName: body.residentLocationName,
        residentLocationAddress: body.residentLocationAddress,
        residentLocationLat: body.residentLocationLat,
        residentLocationLng: body.residentLocationLng,
        checkInDateTime: checkIn,
        checkOutDateTime: checkOut,
        numDays: body.numDays,
      },
    });

    await this.recomputeBoth(planId);
    return cluster;
  }

  async update(id: string, body: UpdateClusterDto) {
    const cluster = await this.prisma.cluster.findUnique({ where: { id } });
    if (!cluster) throw new NotFoundException(`Cluster ${id} not found`);

    const updated = await this.prisma.cluster.update({
      where: { id },
      data: {
        ...(body.residentLocationName !== undefined && {
          residentLocationName: body.residentLocationName,
        }),
        ...(body.residentLocationAddress !== undefined && {
          residentLocationAddress: body.residentLocationAddress,
        }),
        ...(body.residentLocationLat !== undefined && {
          residentLocationLat: body.residentLocationLat,
        }),
        ...(body.residentLocationLng !== undefined && {
          residentLocationLng: body.residentLocationLng,
        }),
        ...(body.checkInDateTime !== undefined && {
          checkInDateTime: new Date(body.checkInDateTime),
        }),
        ...(body.checkOutDateTime !== undefined && {
          checkOutDateTime: new Date(body.checkOutDateTime),
        }),
        ...(body.numDays !== undefined && { numDays: body.numDays }),
      },
    });

    await this.recomputeBoth(cluster.planId);
    return updated;
  }

  async remove(id: string) {
    const cluster = await this.prisma.cluster.findUnique({ where: { id } });
    if (!cluster) throw new NotFoundException(`Cluster ${id} not found`);
    await this.prisma.cluster.delete({ where: { id } });
    await this.recomputeBoth(cluster.planId);
    return { id };
  }

  async reorder(planId: string, body: ReorderClustersDto) {
    const clusters = await this.prisma.cluster.findMany({
      where: { planId },
      select: { id: true },
    });
    const ids = new Set(clusters.map((c) => c.id));
    if (body.order.length !== ids.size || body.order.some((id) => !ids.has(id))) {
      throw new BadRequestException('order must include every cluster id on this plan exactly once');
    }

    // Two-phase update to avoid the @@unique([planId, sequenceOrder]) collision
    // while we shuffle: park each at a negative offset first, then write final values.
    await this.prisma.$transaction([
      ...body.order.map((id, idx) =>
        this.prisma.cluster.update({
          where: { id },
          data: { sequenceOrder: -(idx + 1) },
        }),
      ),
      ...body.order.map((id, idx) =>
        this.prisma.cluster.update({
          where: { id },
          data: { sequenceOrder: idx + 1 },
        }),
      ),
    ]);

    await this.recomputeBoth(planId);
    return { planId, order: body.order };
  }
}
