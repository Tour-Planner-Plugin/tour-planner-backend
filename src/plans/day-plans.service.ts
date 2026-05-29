import { Inject, Injectable, NotFoundException, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from '../scheduling/scheduler.service';
import { CreateDayPlanDto, DayEndTypeDto } from './dto/create-day-plan.dto';
import { UpdateDayPlanDto } from './dto/update-day-plan.dto';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class DayPlansService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => SchedulerService))
    private readonly scheduler: SchedulerService,
  ) {}

  async create(clusterId: string, body: CreateDayPlanDto) {
    const cluster = await this.prisma.cluster.findUnique({
      where: { id: clusterId },
      include: { dayPlans: true },
    });
    if (!cluster) throw new NotFoundException(`Cluster ${clusterId} not found`);

    const existingCount = cluster.dayPlans.length;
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

    await this.scheduler.recompute(cluster.planId);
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

    await this.scheduler.recompute(day.cluster.planId);
    return updated;
  }

  async remove(id: string) {
    const day = await this.prisma.dayPlan.findUnique({
      where: { id },
      include: { cluster: true },
    });
    if (!day) throw new NotFoundException(`Day plan ${id} not found`);
    await this.prisma.dayPlan.delete({ where: { id } });
    await this.scheduler.recompute(day.cluster.planId);
    return { id };
  }
}
