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

  /**
   * No-op until Module 4 lands. Module 3 callers (Plans / Clusters / DayPlans
   * services) invoke this after every mutation; the contract says it returns
   * warnings. For now we return an empty list so writes don't 500.
   */
  async recompute(planId: string): Promise<{ warnings: SchedulerWarning[] }> {
    this.logger.debug(`recompute(${planId}) — no-op until Module 4 lands`);
    return { warnings: [] };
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
