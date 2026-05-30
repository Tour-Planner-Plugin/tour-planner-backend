import { BadRequestException, Inject, Injectable, NotFoundException, forwardRef } from '@nestjs/common';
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
      orderBy: { updatedAt: 'desc' },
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
            incomingRide: true,
          },
        },
        rides: { orderBy: [{ dayPlanId: 'asc' }, { sequenceInDay: 'asc' }] },
      },
    });
    if (!plan) throw new NotFoundException(`Plan ${id} not found`);
    return plan;
  }

  async create(userId: string, body: CreatePlanDto) {
    const arrivalDate = new Date(body.arrivalDateTime);
    const departureDate = new Date(body.departureDateTime);
    if (Number.isNaN(arrivalDate.getTime()) || Number.isNaN(departureDate.getTime())) {
      throw new BadRequestException('arrival/departure must be valid ISO datetimes');
    }
    if (departureDate <= arrivalDate) {
      throw new BadRequestException('departureDateTime must be after arrivalDateTime');
    }
    const plan = await this.prisma.plan.create({
      data: {
        userId,
        title: body.title,
        status: 'DRAFT',
        arrivalDateTime: arrivalDate,
        arrivalLocationName: body.arrivalLocationName,
        arrivalLocationAddress: body.arrivalLocationAddress ?? null,
        arrivalLocationLat: body.arrivalLocationLat,
        arrivalLocationLng: body.arrivalLocationLng,
        departureDateTime: departureDate,
        departureLocationName: body.departureLocationName,
        departureLocationAddress: body.departureLocationAddress ?? null,
        departureLocationLat: body.departureLocationLat,
        departureLocationLng: body.departureLocationLng,
      },
    });
    await this.scheduler.recompute(plan.id);
    return plan;
  }

  async update(id: string, body: UpdatePlanDto) {
    const existing = await this.prisma.plan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Plan ${id} not found`);
    await this.prisma.plan.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.arrivalDateTime !== undefined && { arrivalDateTime: new Date(body.arrivalDateTime) }),
        ...(body.arrivalLocationName !== undefined && { arrivalLocationName: body.arrivalLocationName }),
        ...(body.arrivalLocationAddress !== undefined && {
          arrivalLocationAddress: body.arrivalLocationAddress,
        }),
        ...(body.arrivalLocationLat !== undefined && { arrivalLocationLat: body.arrivalLocationLat }),
        ...(body.arrivalLocationLng !== undefined && { arrivalLocationLng: body.arrivalLocationLng }),
        ...(body.departureDateTime !== undefined && { departureDateTime: new Date(body.departureDateTime) }),
        ...(body.departureLocationName !== undefined && { departureLocationName: body.departureLocationName }),
        ...(body.departureLocationAddress !== undefined && {
          departureLocationAddress: body.departureLocationAddress,
        }),
        ...(body.departureLocationLat !== undefined && { departureLocationLat: body.departureLocationLat }),
        ...(body.departureLocationLng !== undefined && { departureLocationLng: body.departureLocationLng }),
        // Arrival meta overrides
        ...(body.arrivalDestinationOverrideName !== undefined && {
          arrivalDestinationOverrideName: body.arrivalDestinationOverrideName,
        }),
        ...(body.arrivalDestinationOverrideAddress !== undefined && {
          arrivalDestinationOverrideAddress: body.arrivalDestinationOverrideAddress,
        }),
        ...(body.arrivalDestinationOverrideLat !== undefined && {
          arrivalDestinationOverrideLat: body.arrivalDestinationOverrideLat,
        }),
        ...(body.arrivalDestinationOverrideLng !== undefined && {
          arrivalDestinationOverrideLng: body.arrivalDestinationOverrideLng,
        }),
        ...(body.arrivalVehicleType !== undefined && { arrivalVehicleType: body.arrivalVehicleType }),
        ...(body.arrivalPaymentMethod !== undefined && {
          arrivalPaymentMethod: body.arrivalPaymentMethod,
        }),
        // Departure meta overrides
        ...(body.departurePickupOverrideName !== undefined && {
          departurePickupOverrideName: body.departurePickupOverrideName,
        }),
        ...(body.departurePickupOverrideAddress !== undefined && {
          departurePickupOverrideAddress: body.departurePickupOverrideAddress,
        }),
        ...(body.departurePickupOverrideLat !== undefined && {
          departurePickupOverrideLat: body.departurePickupOverrideLat,
        }),
        ...(body.departurePickupOverrideLng !== undefined && {
          departurePickupOverrideLng: body.departurePickupOverrideLng,
        }),
        ...(body.departureVehicleType !== undefined && {
          departureVehicleType: body.departureVehicleType,
        }),
        ...(body.departurePaymentMethod !== undefined && {
          departurePaymentMethod: body.departurePaymentMethod,
        }),
      },
    });
    await this.scheduler.recompute(id);
    return this.findOne(id);
  }

  async remove(id: string) {
    const existing = await this.prisma.plan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Plan ${id} not found`);
    await this.prisma.plan.delete({ where: { id } });
    return { id };
  }

  async schedule(id: string) {
    await this.findOne(id);
    return this.handoff.submit(id);
  }
}
