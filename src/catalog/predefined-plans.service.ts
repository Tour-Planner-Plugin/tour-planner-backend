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
import { PricingService } from '../scheduling/pricing.service';
import { MapsService } from '../maps/maps.service';
import { KATUNAYAKE_AIRPORT } from '../common/constants/airport';
import { ListPredefinedPlansQueryDto } from './dto/list-predefined-plans-query.dto';
import { ImportPredefinedPlanDto } from './dto/import-predefined-plan.dto';

// Shape of the JSON we store on PredefinedDayTemplate.destinations.
interface DayDestinationJson {
  destinationId: string;
  spentMinutes: number;
  order: number;
}

// Default hotel check-in / check-out times-of-day for imported clusters.
const CHECKIN_HOUR = 14; // 14:00
const CHECKOUT_HOUR = 11; // 11:00
const DAY_START_HOUR = 9; // 09:00

@Injectable()
export class PredefinedPlansService {
  private readonly logger = new Logger(PredefinedPlansService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => PricingService))
    private readonly pricing: PricingService,
    private readonly maps: MapsService,
  ) {}

  async list(query: ListPredefinedPlansQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    return this.prisma.predefinedPlan.findMany({
      where: {
        ...(query.totalDays !== undefined && { totalDays: query.totalDays }),
        ...(query.baseHotelCity && {
          baseHotelCity: { equals: query.baseHotelCity, mode: 'insensitive' },
        }),
        ...(query.tag && { tags: { has: query.tag } }),
      },
      orderBy: { totalDays: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
  }

  /**
   * Full template tree with destinations hydrated — the detail view renders
   * "Day 2: Temple of the Tooth · Kandy Lake" so we resolve the JSON ids into
   * concrete Destination rows here rather than the frontend doing N lookups.
   */
  async findOne(id: string) {
    const plan = await this.prisma.predefinedPlan.findUnique({
      where: { id },
      include: {
        clusters: {
          orderBy: { sequenceOrder: 'asc' },
          include: { dayTemplates: { orderBy: { dayIndex: 'asc' } } },
        },
      },
    });
    if (!plan) throw new NotFoundException(`Predefined plan ${id} not found`);

    const destinationIds = new Set<string>();
    for (const c of plan.clusters) {
      for (const d of c.dayTemplates) {
        const list = (d.destinations as unknown as DayDestinationJson[]) ?? [];
        for (const dest of list) destinationIds.add(dest.destinationId);
      }
    }
    const destinations = await this.prisma.destination.findMany({
      where: { id: { in: [...destinationIds] } },
    });
    const byId = new Map(destinations.map((d) => [d.id, d]));

    return {
      ...plan,
      clusters: plan.clusters.map((c) => ({
        ...c,
        dayTemplates: c.dayTemplates.map((d) => {
          const list = (d.destinations as unknown as DayDestinationJson[]) ?? [];
          const hydrated = list
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((entry) => {
              const dest = byId.get(entry.destinationId);
              return {
                destinationId: entry.destinationId,
                spentMinutes: entry.spentMinutes,
                order: entry.order,
                name: dest?.name ?? 'Unknown destination',
                city: dest?.city ?? null,
                category: dest?.category ?? null,
                lat: dest?.lat ?? 0,
                lng: dest?.lng ?? 0,
                imageUrl: dest?.imageUrl ?? null,
              };
            });
          return { ...d, destinations: hydrated };
        }),
      })),
    };
  }

  /**
   * Transactional deep-copy: PredefinedPlan template → new editable Plan.
   *
   * Dates are laid out from `body.arrivalDateTime`:
   *   cluster[0].checkIn = arrival + 0 days @ 14:00
   *   cluster[i].checkIn = cluster[i-1].checkIn + cluster[i-1].numDays days
   *   day[j].date        = cluster.checkIn + (j-1) days
   *   day[j].startTime   = day.date @ 09:00
   *
   * No auto-fit: if sum(numDays) !== stayDays the frontend banner tells the
   * user to resize. Meta-rides (ARRIVAL_META / DEPARTURE_META) are NOT created
   * here — they materialise on dispatch like every other DRAFT plan.
   */
  async importToUser(predefinedPlanId: string, userId: string, body: ImportPredefinedPlanDto) {
    const template = await this.prisma.predefinedPlan.findUnique({
      where: { id: predefinedPlanId },
      include: {
        clusters: {
          orderBy: { sequenceOrder: 'asc' },
          include: { dayTemplates: { orderBy: { dayIndex: 'asc' } } },
        },
      },
    });
    if (!template) throw new NotFoundException(`Predefined plan ${predefinedPlanId} not found`);

    const arrivalDate = new Date(body.arrivalDateTime);
    const departureDate = new Date(body.departureDateTime);
    if (Number.isNaN(arrivalDate.getTime()) || Number.isNaN(departureDate.getTime())) {
      throw new BadRequestException('arrival/departure must be valid ISO datetimes');
    }
    if (departureDate <= arrivalDate) {
      throw new BadRequestException('departureDateTime must be after arrivalDateTime');
    }

    // Resolve every destination referenced by the template in one go.
    const destinationIds = new Set<string>();
    for (const c of template.clusters) {
      for (const d of c.dayTemplates) {
        const list = (d.destinations as unknown as DayDestinationJson[]) ?? [];
        for (const dest of list) destinationIds.add(dest.destinationId);
      }
    }
    const destinationRows = await this.prisma.destination.findMany({
      where: { id: { in: [...destinationIds] } },
    });
    const destinationById = new Map(destinationRows.map((d) => [d.id, d]));

    // Pre-compute travel distances for every intra-day ride. OSRM is cheap and
    // doing this outside the transaction keeps the DB tx short. If any fail,
    // we fall back to zero — pricing still runs.
    interface PrecomputedRide {
      clusterIndex: number;
      dayIndex: number; // 1..N
      sequenceInDay: number;
      pickupName: string;
      pickupAddress: string | null;
      pickupLat: number;
      pickupLng: number;
      destinationName: string;
      destinationAddress: string | null;
      destinationLat: number;
      destinationLng: number;
      destinationCatalogId: string | null;
      spentTimeMinutes: number;
      travelDistanceKm: number;
      travelDurationMinutes: number;
    }
    const precomputed: PrecomputedRide[] = [];

    for (let ci = 0; ci < template.clusters.length; ci++) {
      const cluster = template.clusters[ci];
      for (const day of cluster.dayTemplates) {
        const list = ((day.destinations as unknown as DayDestinationJson[]) ?? [])
          .slice()
          .sort((a, b) => a.order - b.order);
        let prevLat = cluster.residentLocationLat;
        let prevLng = cluster.residentLocationLng;
        let prevName = cluster.residentLocationName;
        for (let i = 0; i < list.length; i++) {
          const entry = list[i];
          const dest = destinationById.get(entry.destinationId);
          if (!dest) {
            this.logger.warn(`destination ${entry.destinationId} missing from catalog — skipping`);
            continue;
          }
          let travelDistanceKm = 0;
          let travelDurationMinutes = 0;
          try {
            const m = await this.maps.distance({
              originLat: prevLat,
              originLng: prevLng,
              destLat: dest.lat,
              destLng: dest.lng,
            });
            travelDistanceKm = m.distanceKm;
            travelDurationMinutes = m.durationMinutes;
          } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : String(e);
            this.logger.warn(`OSRM distance failed for ${prevName}→${dest.name}: ${msg}`);
          }
          precomputed.push({
            clusterIndex: ci,
            dayIndex: day.dayIndex,
            sequenceInDay: i + 1,
            pickupName: prevName,
            pickupAddress: null,
            pickupLat: prevLat,
            pickupLng: prevLng,
            destinationName: dest.name,
            destinationAddress: null,
            destinationLat: dest.lat,
            destinationLng: dest.lng,
            destinationCatalogId: dest.id,
            spentTimeMinutes: entry.spentMinutes,
            travelDistanceKm,
            travelDurationMinutes,
          });
          prevLat = dest.lat;
          prevLng = dest.lng;
          prevName = dest.name;
        }
      }
    }

    // Date helpers — all derived from arrivalDate.
    const arrivalDay = startOfDay(arrivalDate);
    const clusterCheckInDates: Date[] = [];
    let acc = 0;
    for (const c of template.clusters) {
      const checkIn = addDays(arrivalDay, acc);
      checkIn.setHours(CHECKIN_HOUR, 0, 0, 0);
      clusterCheckInDates.push(checkIn);
      acc += c.numDays;
    }

    const newPlanId = await this.prisma.$transaction(async (tx) => {
      const plan = await tx.plan.create({
        data: {
          userId,
          title: body.title ?? template.title,
          status: 'DRAFT',
          arrivalDateTime: arrivalDate,
          arrivalLocationName: KATUNAYAKE_AIRPORT.name,
          arrivalLocationAddress: KATUNAYAKE_AIRPORT.address,
          arrivalLocationLat: KATUNAYAKE_AIRPORT.lat,
          arrivalLocationLng: KATUNAYAKE_AIRPORT.lng,
          departureDateTime: departureDate,
          departureLocationName: KATUNAYAKE_AIRPORT.name,
          departureLocationAddress: KATUNAYAKE_AIRPORT.address,
          departureLocationLat: KATUNAYAKE_AIRPORT.lat,
          departureLocationLng: KATUNAYAKE_AIRPORT.lng,
        },
      });

      // Insert clusters → days; collect day ids keyed by (clusterIndex, dayIndex).
      const dayIdByPair = new Map<string, string>();
      for (let ci = 0; ci < template.clusters.length; ci++) {
        const ct = template.clusters[ci];
        const checkIn = clusterCheckInDates[ci];
        const checkOut = addDays(checkIn, ct.numDays);
        checkOut.setHours(CHECKOUT_HOUR, 0, 0, 0);
        const cluster = await tx.cluster.create({
          data: {
            planId: plan.id,
            sequenceOrder: ct.sequenceOrder,
            residentLocationName: ct.residentLocationName,
            residentLocationAddress: null,
            residentLocationLat: ct.residentLocationLat,
            residentLocationLng: ct.residentLocationLng,
            checkInDateTime: checkIn,
            checkOutDateTime: checkOut,
            numDays: ct.numDays,
          },
        });

        const isLastCluster = ci === template.clusters.length - 1;
        for (const dt of ct.dayTemplates) {
          const date = addDays(checkIn, dt.dayIndex - 1);
          date.setHours(0, 0, 0, 0);
          const startTime = new Date(date);
          startTime.setHours(DAY_START_HOUR, 0, 0, 0);
          const isLastDayOfCluster = dt.dayIndex === ct.numDays;
          const endType =
            isLastDayOfCluster && !isLastCluster ? 'TRANSITION_TO_NEXT_CLUSTER' : 'RETURN_TO_RESIDENT';
          const day = await tx.dayPlan.create({
            data: {
              clusterId: cluster.id,
              dayIndex: dt.dayIndex,
              date,
              startTime,
              endType,
            },
          });
          dayIdByPair.set(`${ci}:${dt.dayIndex}`, day.id);
        }
      }

      // Insert all rides with naive cascading pickup times (scheduler is no-op
      // until Module 4 — this just gives sane initial timestamps).
      const ridesByDay = new Map<string, PrecomputedRide[]>();
      for (const r of precomputed) {
        const key = `${r.clusterIndex}:${r.dayIndex}`;
        const arr = ridesByDay.get(key) ?? [];
        arr.push(r);
        ridesByDay.set(key, arr);
      }
      for (const [key, rides] of ridesByDay) {
        const dayPlanId = dayIdByPair.get(key);
        if (!dayPlanId) continue;
        const [ciStr] = key.split(':');
        const checkIn = clusterCheckInDates[Number(ciStr)];
        const dayIdx = rides[0]?.dayIndex ?? 1;
        const dayStart = addDays(checkIn, dayIdx - 1);
        dayStart.setHours(DAY_START_HOUR, 0, 0, 0);
        let cursor = dayStart.getTime();
        rides.sort((a, b) => a.sequenceInDay - b.sequenceInDay);
        for (const r of rides) {
          await tx.scheduledRide.create({
            data: {
              planId: plan.id,
              rideType: 'INTRA_DAY',
              status: 'PLANNED',
              dayPlanId,
              sequenceInDay: r.sequenceInDay,
              pickupDateTime: new Date(cursor),
              pickupLocationName: r.pickupName,
              pickupLocationAddress: r.pickupAddress,
              pickupLat: r.pickupLat,
              pickupLng: r.pickupLng,
              destinationName: r.destinationName,
              destinationAddress: r.destinationAddress,
              destinationLat: r.destinationLat,
              destinationLng: r.destinationLng,
              destinationCatalogId: r.destinationCatalogId,
              travelDistanceKm: r.travelDistanceKm,
              travelDurationMinutes: r.travelDurationMinutes,
              spentTimeMinutes: r.spentTimeMinutes,
              priceLkr: 0,
            } satisfies Prisma.ScheduledRideUncheckedCreateInput,
          });
          cursor += (r.travelDurationMinutes + r.spentTimeMinutes) * 60_000;
        }
      }

      return plan.id;
    }, { timeout: 30_000, maxWait: 5_000 });

    await this.pricing.recompute(newPlanId);
    return { planId: newPlanId };
  }
}

function startOfDay(d: Date): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  return out;
}

function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}
