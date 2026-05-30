import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from '../scheduling/scheduler.service';
import { HandoffService } from '../scheduling/handoff.service';
import { PricingService } from '../scheduling/pricing.service';
import { MapsService } from '../maps/maps.service';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';

@Injectable()
export class PlansService {
  private readonly logger = new Logger(PlansService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => SchedulerService))
    private readonly scheduler: SchedulerService,
    @Inject(forwardRef(() => HandoffService))
    private readonly handoff: HandoffService,
    @Inject(forwardRef(() => PricingService))
    private readonly pricing: PricingService,
    private readonly maps: MapsService,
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
    await this.pricing.recompute(plan.id);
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
        ...(body.arrivalRideDisabled !== undefined && {
          arrivalRideDisabled: body.arrivalRideDisabled,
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
        ...(body.departureRideDisabled !== undefined && {
          departureRideDisabled: body.departureRideDisabled,
        }),
      },
    });

    // If the user disabled a meta-ride on an already-submitted plan, retire the
    // corresponding ScheduledRide row (and dispatch a CANCEL if dispatched).
    await this.handleMetaDisable(existing, body);

    await this.scheduler.recompute(id);
    await this.pricing.recompute(id);
    return this.findOne(id);
  }

  async remove(id: string) {
    const existing = await this.prisma.plan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Plan ${id} not found`);
    await this.prisma.plan.delete({ where: { id } });
    return { id };
  }

  /**
   * DRAFT → SCHEDULED. Materialises ARRIVAL_META / DEPARTURE_META rows from the
   * current Plan-level config so the rides table holds every leg of the tour.
   */
  async submit(id: string) {
    const plan = await this.findOne(id);
    if (plan.status !== 'DRAFT') {
      throw new BadRequestException(`Plan is ${plan.status}; only DRAFT plans can be submitted`);
    }

    const firstCluster = plan.clusters[0] ?? null;
    const lastCluster = plan.clusters[plan.clusters.length - 1] ?? null;

    // Build the arrival meta-ride payload (skip if disabled or no first cluster).
    const arrivalPayload =
      !plan.arrivalRideDisabled && firstCluster
        ? await this.buildArrivalMetaPayload(plan, firstCluster)
        : null;
    const departurePayload =
      !plan.departureRideDisabled && lastCluster
        ? await this.buildDepartureMetaPayload(plan, lastCluster)
        : null;

    await this.prisma.$transaction(async (tx) => {
      if (arrivalPayload) {
        await tx.scheduledRide.create({ data: arrivalPayload });
      }
      if (departurePayload) {
        await tx.scheduledRide.create({ data: departurePayload });
      }
      await tx.plan.update({ where: { id }, data: { status: 'SCHEDULED' } });
    });

    await this.scheduler.recompute(id);
    await this.pricing.recompute(id);
    return this.findOne(id);
  }

  /**
   * SCHEDULED → ACTIVE. Dispatches every ScheduledRide to the mock PickMe
   * handoff endpoint, one HTTP call per ride (no batching). Each ride that
   * succeeds transitions to HANDED_OFF; once every dispatch is done the plan
   * itself transitions to ACTIVE.
   */
  async dispatch(id: string) {
    const plan = await this.findOne(id);
    if (plan.status !== 'SCHEDULED') {
      throw new BadRequestException(
        `Plan is ${plan.status}; only SCHEDULED plans can be dispatched`,
      );
    }

    // Sort: meta-rides outside a day first (arrival), then intra-day rides,
    // then any meta-rides after (departure). The simplest stable ordering is
    // by rideType (ARRIVAL_META < INTRA_DAY < DEPARTURE_META) then by
    // dayPlan.dayIndex then sequenceInDay. We resolve dayIndex via lookup.
    const dayIndexByDay = new Map<string, number>();
    for (const c of plan.clusters) {
      for (const d of c.dayPlans) {
        dayIndexByDay.set(d.id, d.dayIndex + c.sequenceOrder * 1000);
      }
    }
    const orderedRides = [...plan.rides].sort((a, b) => {
      const order = { ARRIVAL_META: 0, INTRA_DAY: 1, TRANSIT_META: 1, DEPARTURE_META: 2 } as const;
      const oa = order[a.rideType];
      const ob = order[b.rideType];
      if (oa !== ob) return oa - ob;
      const da = a.dayPlanId ? dayIndexByDay.get(a.dayPlanId) ?? 0 : 0;
      const db = b.dayPlanId ? dayIndexByDay.get(b.dayPlanId) ?? 0 : 0;
      if (da !== db) return da - db;
      return (a.sequenceInDay ?? 0) - (b.sequenceInDay ?? 0);
    });

    const handoffRefs: { rideId: string; pickmeRef: string }[] = [];
    for (const ride of orderedRides) {
      const ref = await this.handoff.dispatchSingle(ride.id, 'CREATE');
      if (ref) handoffRefs.push({ rideId: ride.id, pickmeRef: ref });
    }

    await this.prisma.$transaction([
      this.prisma.scheduledRide.updateMany({
        where: { planId: id },
        data: { status: 'HANDED_OFF' },
      }),
      this.prisma.plan.update({ where: { id }, data: { status: 'ACTIVE' } }),
    ]);

    return { plan: await this.findOne(id), handoffRefs };
  }

  /** Legacy shim — kept so /plans/:id/schedule still resolves. */
  async schedule(id: string) {
    return this.dispatch(id);
  }

  // ----- helpers -----

  private async buildArrivalMetaPayload(
    plan: Awaited<ReturnType<PlansService['findOne']>>,
    firstCluster: Awaited<ReturnType<PlansService['findOne']>>['clusters'][number],
  ): Promise<Prisma.ScheduledRideUncheckedCreateInput> {
    const destLat = plan.arrivalDestinationOverrideLat ?? firstCluster.residentLocationLat;
    const destLng = plan.arrivalDestinationOverrideLng ?? firstCluster.residentLocationLng;
    const destName = plan.arrivalDestinationOverrideName ?? firstCluster.residentLocationName;
    const destAddress =
      plan.arrivalDestinationOverrideAddress ?? firstCluster.residentLocationAddress ?? null;

    let travelDistanceKm = 0;
    let travelDurationMinutes = 0;
    try {
      const d = await this.maps.distance({
        originLat: plan.arrivalLocationLat,
        originLng: plan.arrivalLocationLng,
        destLat,
        destLng,
      });
      travelDistanceKm = d.distanceKm;
      travelDurationMinutes = d.durationMinutes;
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      this.logger.warn(`Maps distance failed for arrival meta-ride; storing 0/0. ${message}`);
    }

    return {
      planId: plan.id,
      rideType: 'ARRIVAL_META',
      status: 'PLANNED',
      pickupDateTime: plan.arrivalDateTime,
      pickupLocationName: plan.arrivalLocationName,
      pickupLocationAddress: plan.arrivalLocationAddress,
      pickupLat: plan.arrivalLocationLat,
      pickupLng: plan.arrivalLocationLng,
      destinationName: destName,
      destinationAddress: destAddress,
      destinationLat: destLat,
      destinationLng: destLng,
      vehicleType: plan.arrivalVehicleType,
      paymentMethod: plan.arrivalPaymentMethod,
      travelDistanceKm,
      travelDurationMinutes,
      spentTimeMinutes: 0,
      priceLkr: 0,
    };
  }

  private async buildDepartureMetaPayload(
    plan: Awaited<ReturnType<PlansService['findOne']>>,
    lastCluster: Awaited<ReturnType<PlansService['findOne']>>['clusters'][number],
  ): Promise<Prisma.ScheduledRideUncheckedCreateInput> {
    const pickupLat = plan.departurePickupOverrideLat ?? lastCluster.residentLocationLat;
    const pickupLng = plan.departurePickupOverrideLng ?? lastCluster.residentLocationLng;
    const pickupName = plan.departurePickupOverrideName ?? lastCluster.residentLocationName;
    const pickupAddress =
      plan.departurePickupOverrideAddress ?? lastCluster.residentLocationAddress ?? null;

    let travelDistanceKm = 0;
    let travelDurationMinutes = 0;
    try {
      const d = await this.maps.distance({
        originLat: pickupLat,
        originLng: pickupLng,
        destLat: plan.departureLocationLat,
        destLng: plan.departureLocationLng,
      });
      travelDistanceKm = d.distanceKm;
      travelDurationMinutes = d.durationMinutes;
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      this.logger.warn(`Maps distance failed for departure meta-ride; storing 0/0. ${message}`);
    }

    return {
      planId: plan.id,
      rideType: 'DEPARTURE_META',
      status: 'PLANNED',
      pickupDateTime: plan.departureDateTime,
      pickupLocationName: pickupName,
      pickupLocationAddress: pickupAddress,
      pickupLat,
      pickupLng,
      destinationName: plan.departureLocationName,
      destinationAddress: plan.departureLocationAddress,
      destinationLat: plan.departureLocationLat,
      destinationLng: plan.departureLocationLng,
      vehicleType: plan.departureVehicleType,
      paymentMethod: plan.departurePaymentMethod,
      travelDistanceKm,
      travelDurationMinutes,
      spentTimeMinutes: 0,
      priceLkr: 0,
    };
  }

  /**
   * If a meta-ride was just toggled OFF on a submitted/active plan, retire the
   * materialised ScheduledRide row. On ACTIVE plans the cancel is also pushed
   * to the mock dispatch endpoint so the inbox reflects the change.
   */
  private async handleMetaDisable(existing: { id: string; status: string; arrivalRideDisabled: boolean; departureRideDisabled: boolean }, body: UpdatePlanDto) {
    if (existing.status === 'DRAFT') return;

    const arrivalNowDisabled =
      body.arrivalRideDisabled === true && !existing.arrivalRideDisabled;
    const departureNowDisabled =
      body.departureRideDisabled === true && !existing.departureRideDisabled;

    if (!arrivalNowDisabled && !departureNowDisabled) return;

    const rideTypes = [
      arrivalNowDisabled ? 'ARRIVAL_META' : null,
      departureNowDisabled ? 'DEPARTURE_META' : null,
    ].filter((t): t is 'ARRIVAL_META' | 'DEPARTURE_META' => !!t);

    const rides = await this.prisma.scheduledRide.findMany({
      where: { planId: existing.id, rideType: { in: rideTypes } },
    });

    for (const ride of rides) {
      if (existing.status === 'ACTIVE') {
        await this.handoff.dispatchSingle(ride.id, 'CANCEL');
      }
      await this.prisma.scheduledRide.delete({ where: { id: ride.id } });
    }
  }
}
