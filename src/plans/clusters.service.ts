import { Inject, Injectable, NotFoundException, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from '../scheduling/scheduler.service';
import { CreateClusterDto } from './dto/create-cluster.dto';
import { UpdateClusterDto } from './dto/update-cluster.dto';
import { ReorderClustersDto } from './dto/reorder-clusters.dto';

@Injectable()
export class ClustersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => SchedulerService))
    private readonly scheduler: SchedulerService,
  ) {}

  async create(planId: string, body: CreateClusterDto) {
    const count = await this.prisma.cluster.count({ where: { planId } });
    const cluster = await this.prisma.cluster.create({
      data: {
        planId,
        sequenceOrder: count + 1,
        residentLocationName: body.residentLocationName,
        residentLocationAddress: body.residentLocationAddress,
        residentLocationLat: body.residentLocationLat,
        residentLocationLng: body.residentLocationLng,
        checkInDateTime: new Date(body.checkInDateTime),
        checkOutDateTime: new Date(body.checkOutDateTime),
        numDays: body.numDays,
      },
    });
    await this.scheduler.recompute(planId);
    return cluster;
  }

  async update(id: string, body: UpdateClusterDto) {
    const existing = await this.prisma.cluster.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Cluster ${id} not found`);

    const cluster = await this.prisma.cluster.update({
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
        ...(body.checkInDateTime && { checkInDateTime: new Date(body.checkInDateTime) }),
        ...(body.checkOutDateTime && { checkOutDateTime: new Date(body.checkOutDateTime) }),
        ...(body.numDays !== undefined && { numDays: body.numDays }),
      },
    });
    await this.scheduler.recompute(cluster.planId);
    return cluster;
  }

  async remove(id: string) {
    const cluster = await this.prisma.cluster.findUnique({ where: { id } });
    if (!cluster) throw new NotFoundException(`Cluster ${id} not found`);
    await this.prisma.cluster.delete({ where: { id } });

    // Re-sequence remaining clusters.
    const remaining = await this.prisma.cluster.findMany({
      where: { planId: cluster.planId },
      orderBy: { sequenceOrder: 'asc' },
    });
    for (let i = 0; i < remaining.length; i++) {
      await this.prisma.cluster.update({
        where: { id: remaining[i].id },
        data: { sequenceOrder: i + 1 },
      });
    }
    await this.scheduler.recompute(cluster.planId);
  }

  async reorder(planId: string, body: ReorderClustersDto) {
    for (let i = 0; i < body.order.length; i++) {
      await this.prisma.cluster.update({
        where: { id: body.order[i] },
        data: { sequenceOrder: i + 1 },
      });
    }
    await this.scheduler.recompute(planId);
  }
}
