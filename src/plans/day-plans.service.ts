import { Inject, Injectable, NotFoundException, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from '../scheduling/scheduler.service';
import { CreateDayPlanDto } from './dto/create-day-plan.dto';
import { UpdateDayPlanDto } from './dto/update-day-plan.dto';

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
      include: { dayPlans: { orderBy: { dayIndex: 'asc' } } },
    });
    if (!cluster) throw new NotFoundException(`Cluster ${clusterId} not found`);

    const dayIndex = cluster.dayPlans.length + 1;

    // Auto-generate date: checkInDateTime + (dayIndex − 1) days.
    const checkIn = new Date(cluster.checkInDateTime);
    const date = body.date
      ? new Date(body.date)
      : new Date(checkIn.getTime() + (dayIndex - 1) * 24 * 60 * 60 * 1000);

    // Auto-generate startTime: 9:00 AM on the same calendar day (UTC).
    const startTime = body.startTime
      ? new Date(body.startTime)
      : new Date(date.toISOString().slice(0, 10) + 'T09:00:00.000Z');

    const day = await this.prisma.dayPlan.create({
      data: {
        clusterId,
        dayIndex,
        date,
        startTime,
        endType: body.endType ?? 'RETURN_TO_RESIDENT',
      },
    });

    await this.prisma.cluster.update({
      where: { id: clusterId },
      data: { numDays: dayIndex },
    });

    await this.scheduler.recompute(cluster.planId);
    return day;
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
        ...(body.date && { date: new Date(body.date) }),
        ...(body.startTime && { startTime: new Date(body.startTime) }),
        ...(body.endType && { endType: body.endType }),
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

    // Re-index remaining days within the cluster.
    const remaining = await this.prisma.dayPlan.findMany({
      where: { clusterId: day.clusterId },
      orderBy: { dayIndex: 'asc' },
    });
    for (let i = 0; i < remaining.length; i++) {
      await this.prisma.dayPlan.update({
        where: { id: remaining[i].id },
        data: { dayIndex: i + 1 },
      });
    }
    await this.prisma.cluster.update({
      where: { id: day.clusterId },
      data: { numDays: remaining.length },
    });
    await this.scheduler.recompute(day.cluster.planId);
  }
}
