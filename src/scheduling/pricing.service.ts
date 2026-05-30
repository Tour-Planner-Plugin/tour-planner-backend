import { Injectable, Logger } from '@nestjs/common';
import { VehicleType } from '@prisma/client';
import { PrismaService } from '../common/prisma/prisma.service';

/**
 * Single writer of ride.priceLkr, dayPlan.totalPriceLkr, cluster.totalPriceLkr,
 * plan.totalPriceLkr.
 *
 * Formula:
 *   ride.priceLkr  = (BASE_FARE + PER_KM_RATE × travelDistanceKm) × VEHICLE_FACTOR
 *   day.total      = sum(ride.priceLkr for rides on day)
 *   cluster.total  = sum(day.total) × (1 − discountPercent/100)
 *   cluster.discountPercent = 5 if cluster.rideCount >= 3 else 0
 *   plan.total     = sum(cluster.total) + sum(meta_ride.priceLkr)
 */
@Injectable()
export class PricingService {
  static readonly BASE_FARE_LKR = 200;
  static readonly PER_KM_RATE_LKR = 75;
  static readonly CLUSTER_DISCOUNT_PERCENT = 5;
  static readonly CLUSTER_DISCOUNT_MIN_RIDES = 3;

  // Mirrors `VEHICLES[].fareFactor` in tour-planner-frontend/src/types/ride.ts —
  // tweak in lockstep or extract to a shared schema later.
  static readonly VEHICLE_FACTOR: Record<VehicleType, number> = {
    TUK: 1.0,
    BIKE: 0.6,
    FLEX: 1.2,
    MINI: 1.0,
    CAR: 1.3,
    MINIVAN: 1.6,
    VAN: 2.0,
  };

  private readonly logger = new Logger(PricingService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Used by `PlansService.submit` to price a meta-ride leg before it's persisted. */
  computeRidePrice(distanceKm: number, vehicleType: VehicleType): number {
    const factor = PricingService.VEHICLE_FACTOR[vehicleType] ?? 1.0;
    const raw = (PricingService.BASE_FARE_LKR + PricingService.PER_KM_RATE_LKR * distanceKm) * factor;
    return Math.round(raw * 100) / 100;
  }

  async recompute(planId: string): Promise<void> {
    const plan = await this.prisma.plan.findUnique({
      where: { id: planId },
      include: {
        clusters: { include: { dayPlans: true }, orderBy: { sequenceOrder: 'asc' } },
        rides: true,
      },
    });
    if (!plan) return;

    // 1) Per-ride price.
    for (const ride of plan.rides) {
      const price = this.computeRidePrice(ride.travelDistanceKm, ride.vehicleType);
      await this.prisma.scheduledRide.update({
        where: { id: ride.id },
        data: { priceLkr: price },
      });
    }

    // 2) Per-day totals (intra-day rides only — meta rides live outside a day).
    for (const cluster of plan.clusters) {
      for (const day of cluster.dayPlans) {
        const dayTotal = plan.rides
          .filter((r) => r.dayPlanId === day.id)
          .reduce((s, r) => s + this.computeRidePrice(r.travelDistanceKm, r.vehicleType), 0);
        await this.prisma.dayPlan.update({
          where: { id: day.id },
          data: { totalPriceLkr: dayTotal },
        });
      }
    }

    // 3) Per-cluster totals + discount.
    for (const cluster of plan.clusters) {
      const dayIds = new Set(cluster.dayPlans.map((d) => d.id));
      const clusterRides = plan.rides.filter((r) => r.dayPlanId && dayIds.has(r.dayPlanId));
      const discount =
        clusterRides.length >= PricingService.CLUSTER_DISCOUNT_MIN_RIDES
          ? PricingService.CLUSTER_DISCOUNT_PERCENT
          : 0;
      const sumDays = clusterRides.reduce(
        (s, r) => s + this.computeRidePrice(r.travelDistanceKm, r.vehicleType),
        0,
      );
      const clusterTotal = Math.round(sumDays * (1 - discount / 100) * 100) / 100;
      await this.prisma.cluster.update({
        where: { id: cluster.id },
        data: { totalPriceLkr: clusterTotal, discountPercent: discount },
      });
    }

    // 4) Plan total = sum of cluster totals + meta-ride prices (rides without a dayPlanId).
    const clusterTotalsAgg = await this.prisma.cluster.aggregate({
      where: { planId },
      _sum: { totalPriceLkr: true },
    });
    const metaTotal = plan.rides
      .filter((r) => !r.dayPlanId)
      .reduce((s, r) => s + this.computeRidePrice(r.travelDistanceKm, r.vehicleType), 0);
    const planTotal =
      Math.round((Number(clusterTotalsAgg._sum.totalPriceLkr ?? 0) + metaTotal) * 100) / 100;
    await this.prisma.plan.update({
      where: { id: planId },
      data: { totalPriceLkr: planTotal },
    });

    this.logger.debug(`recompute(${planId}) — done; planTotal=${planTotal}`);
  }
}
