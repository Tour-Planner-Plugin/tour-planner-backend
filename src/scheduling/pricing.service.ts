import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';

/**
 * Single writer of ride.priceLkr, cluster.totalPriceLkr, plan.totalPriceLkr.
 *
 * Formula:
 *   ride.priceLkr  = BASE_FARE + PER_KM_RATE × travelDistanceKm
 *   cluster.total  = sum(ride.priceLkr for rides in cluster) × (1 − discountPercent/100)
 *   cluster.discountPercent = 5 if cluster.rides.length >= 3 else 0
 *   plan.total     = sum(cluster.total) + sum(meta_ride.priceLkr)
 */
@Injectable()
export class PricingService {
  // PoC constants — could move to a RidePriceConfig table later (see docs/database.md).
  static readonly BASE_FARE_LKR = 200;
  static readonly PER_KM_RATE_LKR = 75;
  static readonly CLUSTER_DISCOUNT_PERCENT = 5;
  static readonly CLUSTER_DISCOUNT_MIN_RIDES = 3;

  private readonly logger = new Logger(PricingService.name);

  constructor(private readonly prisma: PrismaService) {}

  computeRidePriceLkr(distanceKm: number): number {
    return PricingService.BASE_FARE_LKR + PricingService.PER_KM_RATE_LKR * distanceKm;
  }

  /**
   * No-op until Module 4 lands. Ride / cluster / plan totals stay at @default(0).
   */
  async recompute(planId: string): Promise<void> {
    this.logger.debug(`recompute(${planId}) — no-op until Module 4 lands`);
  }
}
