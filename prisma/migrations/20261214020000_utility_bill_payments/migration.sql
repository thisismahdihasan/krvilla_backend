-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'BILL_AMOUNT_CHANGED';

-- AlterEnum
ALTER TYPE "AuditEntity" ADD VALUE 'UTILITY_BILL_PAYMENT';

-- AlterTable
ALTER TABLE "Flat" ADD COLUMN "electricityBillId" TEXT;

-- AlterTable
ALTER TABLE "UtilityBill" DROP COLUMN "isPaid",
DROP COLUMN "paidOn",
ADD COLUMN "note" TEXT;

-- CreateTable
CREATE TABLE "UtilityBillPayment" (
    "id" TEXT NOT NULL,
    "utilityBillId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "source" "PaymentSource" NOT NULL,
    "paidOn" DATE NOT NULL,
    "transactionRef" TEXT,
    "note" TEXT,
    "recordedById" TEXT NOT NULL,
    "voidedAt" TIMESTAMP(3),
    "voidReason" TEXT,
    "voidedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UtilityBillPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UtilityBillPayment_utilityBillId_idx" ON "UtilityBillPayment"("utilityBillId");

-- CreateIndex
CREATE INDEX "UtilityBillPayment_paidOn_idx" ON "UtilityBillPayment"("paidOn");

-- CreateIndex
CREATE INDEX "UtilityBillPayment_recordedById_idx" ON "UtilityBillPayment"("recordedById");

-- CreateIndex
CREATE INDEX "UtilityBillPayment_voidedById_idx" ON "UtilityBillPayment"("voidedById");

-- CreateIndex
CREATE UNIQUE INDEX "Flat_electricityBillId_key" ON "Flat"("electricityBillId");

-- CreateIndex
CREATE INDEX "UtilityBill_month_idx" ON "UtilityBill"("month");

-- AddForeignKey
ALTER TABLE "UtilityBillPayment" ADD CONSTRAINT "UtilityBillPayment_utilityBillId_fkey" FOREIGN KEY ("utilityBillId") REFERENCES "UtilityBill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UtilityBillPayment" ADD CONSTRAINT "UtilityBillPayment_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UtilityBillPayment" ADD CONSTRAINT "UtilityBillPayment_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Written by hand from here: Prisma cannot model CHECK constraints or partial unique indexes.

-- A bill payment is more than zero taka, and is never made from the advance
ALTER TABLE "UtilityBillPayment" ADD CONSTRAINT "UtilityBillPayment_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "UtilityBillPayment" ADD CONSTRAINT "UtilityBillPayment_not_from_advance" CHECK ("source"::text <> 'ADVANCE_ADJUSTMENT');

-- A voided payment has a time, a reason and the admin who voided it. A normal payment has none of them.
ALTER TABLE "UtilityBillPayment" ADD CONSTRAINT "UtilityBillPayment_void_fields_together" CHECK (
  ("voidedAt" IS NULL AND "voidReason" IS NULL AND "voidedById" IS NULL)
  OR ("voidedAt" IS NOT NULL AND "voidReason" IS NOT NULL AND "voidedById" IS NOT NULL)
);

-- A bill is paid once. A voided payment does not count, so a bill marked paid by mistake can be paid again later.
CREATE UNIQUE INDEX "UtilityBillPayment_one_per_bill" ON "UtilityBillPayment" ("utilityBillId") WHERE "voidedAt" IS NULL;

-- A flat's bill ID is either a real number or NULL (none), never empty text
ALTER TABLE "Flat" ADD CONSTRAINT "Flat_electricityBillId_not_empty" CHECK ("electricityBillId" IS NULL OR "electricityBillId" <> '');
