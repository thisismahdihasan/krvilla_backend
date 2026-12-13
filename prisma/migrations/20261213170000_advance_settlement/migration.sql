-- AlterTable
ALTER TABLE "Advance" ADD COLUMN "refundAmount" INTEGER,
ADD COLUMN "refundedOn" DATE,
ADD COLUMN "keptAmount" INTEGER,
ADD COLUMN "settledNote" TEXT;

-- CreateIndex
CREATE INDEX "Advance_receivedOn_idx" ON "Advance"("receivedOn");

-- CreateIndex
CREATE INDEX "Advance_refundedOn_idx" ON "Advance"("refundedOn");

-- CreateIndex
CREATE INDEX "Advance_settledOn_idx" ON "Advance"("settledOn");

-- CreateIndex
CREATE INDEX "RentPayment_paidOn_idx" ON "RentPayment"("paidOn");

-- Written by hand from here: Prisma cannot model CHECK constraints.

-- "status"::text is used below because REFUNDED was added to the enum in the migration just before this one,
-- and comparing as text never depends on when that enum value became usable.

-- A HELD advance has no settle day. An adjusted, forfeited or refunded one has it.
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_settledOn_matches_status" CHECK (("status"::text = 'HELD') = ("settledOn" IS NULL));

-- The refund amount and its day are set together, only for an ADJUSTED or REFUNDED advance,
-- a REFUNDED advance always has them, and the refund is more than zero and never more than the advance itself.
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_refund_fields_together" CHECK (("refundAmount" IS NULL) = ("refundedOn" IS NULL));
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_refund_only_when_adjusted_or_refunded" CHECK ("refundAmount" IS NULL OR "status"::text IN ('ADJUSTED', 'REFUNDED'));
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_refunded_has_refund" CHECK ("status"::text <> 'REFUNDED' OR "refundAmount" IS NOT NULL);
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_refund_within_amount" CHECK ("refundAmount" IS NULL OR ("refundAmount" > 0 AND "refundAmount" <= "amount"));

-- The kept part is set only once the advance is settled, is more than zero and never more than the advance,
-- and what is given back plus what is kept is never more than the advance.
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_held_keeps_nothing" CHECK ("status"::text <> 'HELD' OR "keptAmount" IS NULL);
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_kept_within_amount" CHECK ("keptAmount" IS NULL OR ("keptAmount" > 0 AND COALESCE("refundAmount", 0) + "keptAmount" <= "amount"));
