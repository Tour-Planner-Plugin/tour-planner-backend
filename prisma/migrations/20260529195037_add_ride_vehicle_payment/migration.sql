-- CreateEnum
CREATE TYPE "VehicleType" AS ENUM ('TUK', 'BIKE', 'FLEX', 'MINI', 'CAR', 'MINIVAN', 'VAN');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD', 'PROMO');

-- AlterTable
ALTER TABLE "ScheduledRide" ADD COLUMN     "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'CASH',
ADD COLUMN     "vehicleType" "VehicleType" NOT NULL DEFAULT 'CAR';
