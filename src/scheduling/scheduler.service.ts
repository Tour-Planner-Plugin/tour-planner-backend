import { Inject, Injectable, Logger, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { MapsService } from '../maps/maps.service';
import { PricingService } from './pricing.service';

/**
 * Single writer for ScheduledRide.pickupDateTime. Cascades on any change to a
 * ride's pickup, destination, spent time, or its day's startTime / endType.
 *
 * Formula: next_pickup = prev_arrival + spent_time + travel_time × 1.15
 * The 15% is the Sri Lankan traffic buffer (see docs/project-idea.md §3).
 */
@Injectable()
export class SchedulerService {
  static readonly TRAFFIC_BUFFER_MULTIPLIER = 1.15;

  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => MapsService))
    private readonly maps: MapsService,
    private readonly pricing: PricingService,
  ) {}

  async recompute(planId: string): Promise<{ warnings: SchedulerWarning[] }> {
    const plan = await this.prisma.plan.findUnique({
      where: { id: planId },
      include: {
        clusters: {
          orderBy: { sequenceOrder: 'asc' },
          include: {
            dayPlans: {
              orderBy: { dayIndex: 'asc' },
              include: {
                rides: {
                  where: { rideType: 'INTRA_DAY' },
                  orderBy: { sequenceInDay: 'asc' },
                },
              },
            },
          },
        },
      },
    });

    if (!plan) return { warnings: [] };

    const warnings: SchedulerWarning[] = [];

    for (const cluster of plan.clusters) {
      for (const day of cluster.dayPlans) {
        if (day.rides.length === 0) continue;

        // Ensure every ride has travel data; call Maps for rides that are missing it.
        for (const ride of day.rides) {
          if (ride.travelDistanceKm <= 0) {
            try {
              const dist = await this.maps.distance({
                originLat: ride.pickupLat,
                originLng: ride.pickupLng,
                destLat: ride.destinationLat,
                destLng: ride.destinationLng,
              });
              await this.prisma.scheduledRide.update({
                where: { id: ride.id },
                data: {
                  travelDistanceKm: dist.distanceKm,
                  travelDurationMinutes: dist.durationMinutes,
                },
              });
              ride.travelDistanceKm = dist.distanceKm;
              ride.travelDurationMinutes = dist.durationMinutes;
            } catch (err) {
              this.logger.warn(`maps.distance failed for ride ${ride.id}: ${String(err)}`);
            }
          }
        }

        // Cascade pickup times: ride[0] is user-set; ride[i>0] derives from ride[i-1].
        let prevPickup = new Date(day.rides[0].pickupDateTime);

        for (let i = 1; i < day.rides.length; i++) {
          const prev = day.rides[i - 1];
          const bufferedTravelMs =
            prev.travelDurationMinutes * SchedulerService.TRAFFIC_BUFFER_MULTIPLIER * 60_000;
          const spentMs = prev.spentTimeMinutes * 60_000;
          const nextPickup = new Date(prevPickup.getTime() + bufferedTravelMs + spentMs);

          await this.prisma.scheduledRide.update({
            where: { id: day.rides[i].id },
            data: { pickupDateTime: nextPickup },
          });

          day.rides[i] = { ...day.rides[i], pickupDateTime: nextPickup };
          prevPickup = nextPickup;
        }

        // Warn if the last ride's estimated return overflows the cluster checkout.
        const last = day.rides[day.rides.length - 1];
        const lastPickup = new Date(last.pickupDateTime);
        const lastArrival = new Date(
          lastPickup.getTime() +
            last.travelDurationMinutes * SchedulerService.TRAFFIC_BUFFER_MULTIPLIER * 60_000 +
            last.spentTimeMinutes * 60_000,
        );
        const checkout = new Date(cluster.checkOutDateTime);

        if (lastArrival > checkout) {
          warnings.push({
            code: 'CLUSTER_CHECKOUT_VIOLATED',
            dayPlanId: day.id,
            message: `Day ${day.dayIndex} ends at ${lastArrival.toISOString()}, past cluster check-out ${checkout.toISOString()}`,
          });
        }
      }
    }

    // Warn if any day's schedule could jeopardise the departure flight.
    const departure = new Date(plan.departureDateTime);
    for (const cluster of plan.clusters) {
      for (const day of cluster.dayPlans) {
        if (day.rides.length === 0) continue;
        const last = day.rides[day.rides.length - 1];
        const lastPickup = new Date(last.pickupDateTime);
        const lastArrival = new Date(
          lastPickup.getTime() +
            last.travelDurationMinutes * SchedulerService.TRAFFIC_BUFFER_MULTIPLIER * 60_000 +
            last.spentTimeMinutes * 60_000,
        );
        if (lastArrival > departure) {
          warnings.push({
            code: 'FLIGHT_DEPARTURE_AT_RISK',
            rideId: last.id,
            message: `Ride ${last.id} arrives after departure deadline ${departure.toISOString()}`,
          });
        }
      }
    }

    await this.pricing.recompute(planId);
    return { warnings };
  }
}

export interface SchedulerWarning {
  code:
    | 'CLUSTER_CHECKOUT_VIOLATED'
    | 'FLIGHT_DEPARTURE_AT_RISK'
    | 'ARRIVAL_PICKUP_BEFORE_LANDING'
    | 'DAY_OVERFLOW';
  rideId?: string;
  dayPlanId?: string;
  message: string;
}
