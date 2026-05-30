import { Inject, Injectable, NotFoundException, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from '../scheduling/scheduler.service';
import { HandoffService } from '../scheduling/handoff.service';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => SchedulerService))
    private readonly scheduler: SchedulerService,
    @Inject(forwardRef(() => HandoffService))
    private readonly handoff: HandoffService,
  ) {}

  async list(userId: string) {
    return this.prisma.plan.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const plan = await this.prisma.plan.findUnique({
      where: { id },
      include: {
        clusters: {
          orderBy: { sequenceOrder: 'asc' },
          include: {
            dayPlans: { orderBy: { dayIndex: 'asc' } },
          },
        },
        rides: {
          orderBy: [{ dayPlanId: 'asc' }, { sequenceInDay: 'asc' }],
        },
      },
    });
    if (!plan) throw new NotFoundException(`Plan ${id} not found`);
    return plan;
  }

  async create(userId: string, body: CreatePlanDto) {
    const plan = await this.prisma.plan.create({
      data: {
        userId,
        title: body.title,
        arrivalDateTime: new Date(body.arrivalDateTime),
        arrivalLocationName: body.arrivalLocationName,
        arrivalLocationLat: body.arrivalLocationLat,
        arrivalLocationLng: body.arrivalLocationLng,
        departureDateTime: new Date(body.departureDateTime),
        departureLocationName: body.departureLocationName,
        departureLocationLat: body.departureLocationLat,
        departureLocationLng: body.departureLocationLng,
      },
    });
    return this.findOne(plan.id);
  }

  async update(id: string, body: UpdatePlanDto) {
    await this.prisma.plan.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.arrivalDateTime && { arrivalDateTime: new Date(body.arrivalDateTime) }),
        ...(body.arrivalLocationName !== undefined && {
          arrivalLocationName: body.arrivalLocationName,
        }),
        ...(body.arrivalLocationLat !== undefined && {
          arrivalLocationLat: body.arrivalLocationLat,
        }),
        ...(body.arrivalLocationLng !== undefined && {
          arrivalLocationLng: body.arrivalLocationLng,
        }),
        ...(body.departureDateTime && { departureDateTime: new Date(body.departureDateTime) }),
        ...(body.departureLocationName !== undefined && {
          departureLocationName: body.departureLocationName,
        }),
        ...(body.departureLocationLat !== undefined && {
          departureLocationLat: body.departureLocationLat,
        }),
        ...(body.departureLocationLng !== undefined && {
          departureLocationLng: body.departureLocationLng,
        }),
      },
    });
    await this.scheduler.recompute(id);
    return this.findOne(id);
  }

  async remove(id: string) {
    await this.prisma.plan.delete({ where: { id } });
  }

  async schedule(id: string) {
    await this.handoff.submit(id);
    return this.findOne(id);
  }
}
