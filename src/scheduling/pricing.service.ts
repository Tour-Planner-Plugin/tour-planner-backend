import { Injectable } from '@nestjs/common';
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
  static readonly BASE_FARE_LKR = 200;
  static readonly PER_KM_RATE_LKR = 75;
  static readonly CLUSTER_DISCOUNT_PERCENT = 5;
  static readonly CLUSTER_DISCOUNT_MIN_RIDES = 3;

  constructor(private readonly prisma: PrismaService) {}

  computeRidePriceLkr(distanceKm: number): number {
    return PricingService.BASE_FARE_LKR + PricingService.PER_KM_RATE_LKR * distanceKm;
  }

  async recompute(planId: string): Promise<void> {
    // 1. Recompute every intra-day ride price.
    const allRides = await this.prisma.scheduledRide.findMany({ where: { planId } });
    for (const ride of allRides) {
      await this.prisma.scheduledRide.update({
        where: { id: ride.id },
        data: { priceLkr: this.computeRidePriceLkr(ride.travelDistanceKm) },
      });
    }

    // 2. Recompute each cluster total + discount.
    const clusters = await this.prisma.cluster.findMany({
      where: { planId },
      include: { dayPlans: { include: { rides: true } } },
    });

    for (const cluster of clusters) {
      const clusterRides = cluster.dayPlans.flatMap((d) => d.rides);
      const discountPercent =
        clusterRides.length >= PricingService.CLUSTER_DISCOUNT_MIN_RIDES
          ? PricingService.CLUSTER_DISCOUNT_PERCENT
          : 0;
      const subtotal = clusterRides.reduce(
        (sum, r) => sum + this.computeRidePriceLkr(r.travelDistanceKm),
        0,
      );
      await this.prisma.cluster.update({
        where: { id: cluster.id },
        data: { totalPriceLkr: subtotal * (1 - discountPercent / 100), discountPercent },
      });
    }

    // 3. Recompute plan total = cluster totals + meta-ride prices.
    const updatedClusters = await this.prisma.cluster.findMany({ where: { planId } });
    const metaRides = await this.prisma.scheduledRide.findMany({
      where: { planId, dayPlanId: null },
    });
    const clusterTotal = updatedClusters.reduce((sum, c) => sum + Number(c.totalPriceLkr), 0);
    const metaTotal = metaRides.reduce(
      (sum, r) => sum + this.computeRidePriceLkr(r.travelDistanceKm),
      0,
    );
    await this.prisma.plan.update({
      where: { id: planId },
      data: { totalPriceLkr: clusterTotal + metaTotal },
    });
  }
}
