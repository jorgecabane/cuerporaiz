-- CreateEnum
CREATE TYPE "LiveModalityLabel" AS ENUM ('PRESENTIAL', 'ONLINE', 'HYBRID', 'LIVE');

-- AlterTable
ALTER TABLE "Center" ADD COLUMN     "liveModalityLabel" "LiveModalityLabel" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "maxReservationsPerMonth" INTEGER;

-- CreateTable
CREATE TABLE "UserPlanFreeze" (
    "id" TEXT NOT NULL,
    "userPlanId" TEXT NOT NULL,
    "frozenAt" TIMESTAMP(3) NOT NULL,
    "unfrozenAt" TIMESTAMP(3),

    CONSTRAINT "UserPlanFreeze_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserPlanFreeze_userPlanId_idx" ON "UserPlanFreeze"("userPlanId");

-- AddForeignKey
ALTER TABLE "UserPlanFreeze" ADD CONSTRAINT "UserPlanFreeze_userPlanId_fkey" FOREIGN KEY ("userPlanId") REFERENCES "UserPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

