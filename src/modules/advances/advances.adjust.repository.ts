import type { Prisma } from "../../generated/prisma/client";
import type { AdvanceStatus, ReceiptLanguage } from "../../generated/prisma/enums";
import { dateOnlyFromDate } from "../../lib/date-only";
import { prisma } from "../../lib/prisma";
import { type ChargeTotals, lockChargeAndReadTotals, paymentSelect } from "../rent-charges/rent-charges.repository";
import type { AdjustmentPlan } from "./advances.rules";

// Queries for "Adjust from advance", and for undoing it when its rent payment is voided

export type LockedAdvance = {
  amount: number;
  status: AdvanceStatus;
};

export type AdjustmentInput = {
  tenancyId: string;
  rentChargeId: string;
  adjustedOn: Date;
  note: string | null;
  receiptToken: string;
  receiptLanguage: ReceiptLanguage;
};

// Locks the advance until the transaction ends, so it can be adjusted or forfeited only once
async function lockAdvance(tx: Prisma.TransactionClient, tenancyId: string): Promise<(LockedAdvance & { id: string }) | null> {
  const rows = await tx.$queryRaw<(LockedAdvance & { id: string })[]>`
    SELECT "id", "amount", "status" FROM "Advance" WHERE "tenancyId" = ${tenancyId} FOR UPDATE`;
  return rows[0] ?? null;
}

// The advance pays (part of) a month: one rent payment with source ADVANCE_ADJUSTMENT, and the advance
// becomes ADJUSTED with any refund. All rows and both audit rows are saved together or not at all.
// planAdjustment runs while the advance and the month are locked, and throws to stop.
// Returns null when the advance or the month does not exist.
export function adjustAdvanceWithAudit(
  actorId: string,
  input: AdjustmentInput,
  planAdjustment: (advance: LockedAdvance, month: ChargeTotals) => AdjustmentPlan,
) {
  return prisma.$transaction(async (tx) => {
    const advance = await lockAdvance(tx, input.tenancyId);
    const month = await lockChargeAndReadTotals(tx, input.rentChargeId);
    if (!advance || !month) return null;
    const plan = planAdjustment(advance, month);

    const payment = await tx.rentPayment.create({
      data: {
        rentChargeId: input.rentChargeId,
        amount: plan.usedAmount,
        source: "ADVANCE_ADJUSTMENT",
        paidOn: input.adjustedOn,
        receiptToken: input.receiptToken,
        receiptLanguage: input.receiptLanguage,
        recordedById: actorId,
      },
      select: paymentSelect,
    });
    await tx.advance.update({
      where: { id: advance.id },
      data: {
        status: "ADJUSTED",
        settledOn: input.adjustedOn,
        refundAmount: plan.refund?.amount ?? null,
        refundedOn: plan.refund?.on ?? null,
        keptAmount: plan.keptAmount > 0 ? plan.keptAmount : null,
        settledNote: input.note,
      },
      select: { id: true },
    });
    await tx.auditLog.createMany({
      data: [
        {
          actorId,
          entity: "RENT_PAYMENT",
          entityId: payment.id,
          action: "CREATED",
          details: { rentChargeId: input.rentChargeId, amount: plan.usedAmount, source: "ADVANCE_ADJUSTMENT" },
        },
        {
          actorId,
          entity: "ADVANCE",
          entityId: advance.id,
          action: "ADVANCE_ADJUSTED",
          details: {
            rentChargeId: input.rentChargeId,
            paymentId: payment.id,
            usedAmount: plan.usedAmount,
            refundAmount: plan.refund?.amount ?? 0,
            keptAmount: plan.keptAmount,
            note: input.note,
          },
        },
      ],
    });
    return payment;
  });
}

// Called inside the void of an advance adjustment payment: the advance goes back to HELD and its
// refund record is cleared, so the admin can adjust it again with the right numbers.
export async function reopenAdjustedAdvance(
  tx: Prisma.TransactionClient,
  actorId: string,
  tenancyId: string,
  voidedPaymentId: string,
) {
  const advance = await tx.advance.findUnique({
    where: { tenancyId },
    select: {
      id: true,
      status: true,
      settledOn: true,
      refundAmount: true,
      refundedOn: true,
      keptAmount: true,
      settledNote: true,
    },
  });
  if (advance?.status !== "ADJUSTED") return;

  await tx.advance.update({
    where: { id: advance.id },
    data: { status: "HELD", settledOn: null, refundAmount: null, refundedOn: null, keptAmount: null, settledNote: null },
    select: { id: true },
  });
  await tx.auditLog.create({
    data: {
      actorId,
      entity: "ADVANCE",
      entityId: advance.id,
      action: "UPDATED",
      details: {
        reopenedBecause: "Its rent adjustment payment was voided",
        voidedPaymentId,
        before: {
          settledOn: advance.settledOn ? dateOnlyFromDate(advance.settledOn) : null,
          refundAmount: advance.refundAmount,
          refundedOn: advance.refundedOn ? dateOnlyFromDate(advance.refundedOn) : null,
          keptAmount: advance.keptAmount,
          settledNote: advance.settledNote,
        },
      },
    },
    select: { id: true },
  });
}
