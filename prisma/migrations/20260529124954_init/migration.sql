-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DayEndType" AS ENUM ('RETURN_TO_RESIDENT', 'TRANSITION_TO_NEXT_CLUSTER');

-- CreateEnum
CREATE TYPE "RideType" AS ENUM ('INTRA_DAY', 'ARRIVAL_META', 'DEPARTURE_META', 'TRANSIT_META');

-- CreateEnum
CREATE TYPE "RideStatus" AS ENUM ('PLANNED', 'HANDED_OFF', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Destination" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "category" TEXT,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "recommendedDurationMinutes" INTEGER NOT NULL DEFAULT 120,
    "city" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Destination_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PredefinedPlan" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "totalDays" INTEGER NOT NULL,
    "baseHotelCity" TEXT,
    "tags" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PredefinedPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PredefinedClusterTemplate" (
    "id" TEXT NOT NULL,
    "predefinedPlanId" TEXT NOT NULL,
    "sequenceOrder" INTEGER NOT NULL,
    "residentLocationName" TEXT NOT NULL,
    "residentLocationCity" TEXT NOT NULL,
    "residentLocationLat" DOUBLE PRECISION NOT NULL,
    "residentLocationLng" DOUBLE PRECISION NOT NULL,
    "numDays" INTEGER NOT NULL,

    CONSTRAINT "PredefinedClusterTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PredefinedDayTemplate" (
    "id" TEXT NOT NULL,
    "clusterTemplateId" TEXT NOT NULL,
    "dayIndex" INTEGER NOT NULL,
    "destinations" JSONB NOT NULL,

    CONSTRAINT "PredefinedDayTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" "PlanStatus" NOT NULL DEFAULT 'DRAFT',
    "arrivalDateTime" TIMESTAMP(3) NOT NULL,
    "arrivalLocationName" TEXT NOT NULL,
    "arrivalLocationLat" DOUBLE PRECISION NOT NULL,
    "arrivalLocationLng" DOUBLE PRECISION NOT NULL,
    "departureDateTime" TIMESTAMP(3) NOT NULL,
    "departureLocationName" TEXT NOT NULL,
    "departureLocationLat" DOUBLE PRECISION NOT NULL,
    "departureLocationLng" DOUBLE PRECISION NOT NULL,
    "totalPriceLkr" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cluster" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "sequenceOrder" INTEGER NOT NULL,
    "residentLocationName" TEXT NOT NULL,
    "residentLocationAddress" TEXT,
    "residentLocationLat" DOUBLE PRECISION NOT NULL,
    "residentLocationLng" DOUBLE PRECISION NOT NULL,
    "checkInDateTime" TIMESTAMP(3) NOT NULL,
    "checkOutDateTime" TIMESTAMP(3) NOT NULL,
    "numDays" INTEGER NOT NULL,
    "totalPriceLkr" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "discountPercent" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Cluster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DayPlan" (
    "id" TEXT NOT NULL,
    "clusterId" TEXT NOT NULL,
    "dayIndex" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endType" "DayEndType" NOT NULL DEFAULT 'RETURN_TO_RESIDENT',

    CONSTRAINT "DayPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduledRide" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "rideType" "RideType" NOT NULL,
    "status" "RideStatus" NOT NULL DEFAULT 'PLANNED',
    "dayPlanId" TEXT,
    "sequenceInDay" INTEGER,
    "incomingClusterId" TEXT,
    "pickupDateTime" TIMESTAMP(3) NOT NULL,
    "pickupLocationName" TEXT NOT NULL,
    "pickupLat" DOUBLE PRECISION NOT NULL,
    "pickupLng" DOUBLE PRECISION NOT NULL,
    "destinationName" TEXT NOT NULL,
    "destinationLat" DOUBLE PRECISION NOT NULL,
    "destinationLng" DOUBLE PRECISION NOT NULL,
    "travelDistanceKm" DOUBLE PRECISION NOT NULL,
    "travelDurationMinutes" INTEGER NOT NULL,
    "spentTimeMinutes" INTEGER NOT NULL DEFAULT 0,
    "priceLkr" DECIMAL(10,2) NOT NULL,
    "destinationCatalogId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScheduledRide_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "PredefinedPlan_totalDays_idx" ON "PredefinedPlan"("totalDays");

-- CreateIndex
CREATE INDEX "PredefinedPlan_baseHotelCity_idx" ON "PredefinedPlan"("baseHotelCity");

-- CreateIndex
CREATE UNIQUE INDEX "PredefinedClusterTemplate_predefinedPlanId_sequenceOrder_key" ON "PredefinedClusterTemplate"("predefinedPlanId", "sequenceOrder");

-- CreateIndex
CREATE UNIQUE INDEX "PredefinedDayTemplate_clusterTemplateId_dayIndex_key" ON "PredefinedDayTemplate"("clusterTemplateId", "dayIndex");

-- CreateIndex
CREATE INDEX "Plan_userId_status_idx" ON "Plan"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Cluster_planId_sequenceOrder_key" ON "Cluster"("planId", "sequenceOrder");

-- CreateIndex
CREATE UNIQUE INDEX "DayPlan_clusterId_dayIndex_key" ON "DayPlan"("clusterId", "dayIndex");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduledRide_incomingClusterId_key" ON "ScheduledRide"("incomingClusterId");

-- CreateIndex
CREATE INDEX "ScheduledRide_planId_idx" ON "ScheduledRide"("planId");

-- CreateIndex
CREATE INDEX "ScheduledRide_dayPlanId_sequenceInDay_idx" ON "ScheduledRide"("dayPlanId", "sequenceInDay");

-- AddForeignKey
ALTER TABLE "PredefinedClusterTemplate" ADD CONSTRAINT "PredefinedClusterTemplate_predefinedPlanId_fkey" FOREIGN KEY ("predefinedPlanId") REFERENCES "PredefinedPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PredefinedDayTemplate" ADD CONSTRAINT "PredefinedDayTemplate_clusterTemplateId_fkey" FOREIGN KEY ("clusterTemplateId") REFERENCES "PredefinedClusterTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cluster" ADD CONSTRAINT "Cluster_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DayPlan" ADD CONSTRAINT "DayPlan_clusterId_fkey" FOREIGN KEY ("clusterId") REFERENCES "Cluster"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledRide" ADD CONSTRAINT "ScheduledRide_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledRide" ADD CONSTRAINT "ScheduledRide_dayPlanId_fkey" FOREIGN KEY ("dayPlanId") REFERENCES "DayPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledRide" ADD CONSTRAINT "ScheduledRide_incomingClusterId_fkey" FOREIGN KEY ("incomingClusterId") REFERENCES "Cluster"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledRide" ADD CONSTRAINT "ScheduledRide_destinationCatalogId_fkey" FOREIGN KEY ("destinationCatalogId") REFERENCES "Destination"("id") ON DELETE SET NULL ON UPDATE CASCADE;
