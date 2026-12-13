-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'PAYMENT_VOIDED';

-- AlterTable
ALTER TABLE "RentPayment" ADD COLUMN "note" TEXT,
ADD COLUMN "voidedAt" TIMESTAMP(3),
ADD COLUMN "voidReason" TEXT,
ADD COLUMN "voidedById" TEXT;

-- CreateIndex
CREATE INDEX "RentPayment_voidedById_idx" ON "RentPayment"("voidedById");

-- AddForeignKey
ALTER TABLE "RentPayment" ADD CONSTRAINT "RentPayment_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Written by hand from here: Prisma cannot model CHECK constraints or partial unique indexes.

-- A voided payment has a time, a reason and the admin who voided it. A normal payment has none of them.
ALTER TABLE "RentPayment" ADD CONSTRAINT "RentPayment_void_fields_together" CHECK (
  ("voidedAt" IS NULL AND "voidReason" IS NULL AND "voidedById" IS NULL)
  OR ("voidedAt" IS NOT NULL AND "voidReason" IS NOT NULL AND "voidedById" IS NOT NULL)
);

-- The same TrxID cannot be used twice on the same month. A voided payment does not count,
-- so after voiding a wrong entry the admin can enter it again with the same TrxID.
DROP INDEX "RentPayment_rentChargeId_transactionRef_key";
CREATE UNIQUE INDEX "RentPayment_one_trx_per_charge" ON "RentPayment" ("rentChargeId", "transactionRef")
  WHERE "voidedAt" IS NULL AND "transactionRef" IS NOT NULL;
