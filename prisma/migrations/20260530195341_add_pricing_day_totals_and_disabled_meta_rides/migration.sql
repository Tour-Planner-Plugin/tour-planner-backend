-- AlterTable
ALTER TABLE "DayPlan" ADD COLUMN     "totalPriceLkr" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "arrivalRideDisabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "departureRideDisabled" BOOLEAN NOT NULL DEFAULT false;
