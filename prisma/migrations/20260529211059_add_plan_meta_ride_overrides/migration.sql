-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "arrivalDestinationOverrideLat" DOUBLE PRECISION,
ADD COLUMN     "arrivalDestinationOverrideLng" DOUBLE PRECISION,
ADD COLUMN     "arrivalDestinationOverrideName" TEXT,
ADD COLUMN     "arrivalPaymentMethod" "PaymentMethod" NOT NULL DEFAULT 'CASH',
ADD COLUMN     "arrivalVehicleType" "VehicleType" NOT NULL DEFAULT 'CAR',
ADD COLUMN     "departurePaymentMethod" "PaymentMethod" NOT NULL DEFAULT 'CASH',
ADD COLUMN     "departurePickupOverrideLat" DOUBLE PRECISION,
ADD COLUMN     "departurePickupOverrideLng" DOUBLE PRECISION,
ADD COLUMN     "departurePickupOverrideName" TEXT,
ADD COLUMN     "departureVehicleType" "VehicleType" NOT NULL DEFAULT 'CAR';
