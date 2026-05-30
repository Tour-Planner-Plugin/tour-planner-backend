-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "arrivalDestinationOverrideAddress" TEXT,
ADD COLUMN     "arrivalLocationAddress" TEXT,
ADD COLUMN     "departureLocationAddress" TEXT,
ADD COLUMN     "departurePickupOverrideAddress" TEXT;

-- AlterTable
ALTER TABLE "ScheduledRide" ADD COLUMN     "destinationAddress" TEXT,
ADD COLUMN     "pickupLocationAddress" TEXT;
