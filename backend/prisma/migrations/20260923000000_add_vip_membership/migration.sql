-- AlterTable
ALTER TABLE "User" ADD COLUMN "isVip" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "vipExpiresAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Video" ADD COLUMN "isVipOnly" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "VipOrder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "qrPayload" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VipOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VipOrder_userId_idx" ON "VipOrder"("userId");

-- CreateIndex
CREATE INDEX "VipOrder_status_idx" ON "VipOrder"("status");

-- AddForeignKey
ALTER TABLE "VipOrder" ADD CONSTRAINT "VipOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
