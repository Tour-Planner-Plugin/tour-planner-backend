/*
  Warnings:

  - You are about to drop the column `imageUrl` on the `PredefinedPlan` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "PredefinedPlan" DROP COLUMN "imageUrl",
ADD COLUMN     "imageUrls" TEXT[] DEFAULT ARRAY[]::TEXT[];
