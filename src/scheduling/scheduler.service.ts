import { Inject, Injectable, forwardRef } from '@nestjs/common';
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

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => MapsService))
    private readonly maps: MapsService,
    private readonly pricing: PricingService,
  ) {}

  /**
   * Walks every ride in plan in chronological order, recomputes pickup times,
   * refreshes Maps data for changed legs, then delegates to PricingService.
   * Returns soft warnings for at-risk deadlines.
   */
  async recompute(_planId: string): Promise<{ warnings: SchedulerWarning[] }> {
    // TODO: implement cascade. Steps:
    //  1. Load plan with clusters, dayPlans, rides (ordered).
    //  2. For each ride whose endpoints changed, call maps.distance() and persist
    //     travelDistanceKm + travelDurationMinutes.
    //  3. Walk arrival meta → cluster 1 → days[] → transit meta → cluster 2 → ...
    //     setting pickupDateTime on each ride.
    //  4. Validate hard deadlines (cluster.checkOutDateTime, plan.departureDateTime).
    //     Collect warnings rather than throwing.
    //  5. Call pricing.recompute(planId).
    throw new Error('Not implemented');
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
