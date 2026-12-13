import type { PaymentSource, ReceiptLanguage } from "../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { type ChargeTotals, lockChargeAndReadTotals, paymentSelect } from "../rent-charges/rent-charges.repository";

export type NewPayment = {
  rentChargeId: string;
  amount: number;
  source: PaymentSource;
  paidOn: Date;
  transactionRef: string | null;
  note: string | null;
  receiptToken: string;
  receiptLanguage: ReceiptLanguage;
};

// checkPayment runs while the month's row is locked and throws to stop the payment.
// Returns null when the rent charge does not exist.
export function createPaymentWithAudit(
  actorId: string,
  payment: NewPayment,
  checkPayment: (current: ChargeTotals) => void,
) {
  return prisma.$transaction(async (tx) => {
    const current = await lockChargeAndReadTotals(tx, payment.rentChargeId);
    if (!current) return null;
    checkPayment(current);

    const created = await tx.rentPayment.create({
      data: { ...payment, recordedById: actorId },
      select: paymentSelect,
    });
    await tx.auditLog.create({
      data: {
        actorId,
        entity: "RENT_PAYMENT",
        entityId: created.id,
        action: "CREATED",
        details: { rentChargeId: payment.rentChargeId, amount: payment.amount, source: payment.source },
      },
      select: { id: true },
    });
    return created;
  });
}

export function findPaymentBasics(id: string) {
  return prisma.rentPayment.findUnique({
    where: { id },
    select: { rentChargeId: true, voidedAt: true },
  });
}

// Marks the payment as voided, only if it is not voided yet. The row itself stays.
// Returns false when someone else voided it first.
export function voidPaymentWithAudit(actorId: string, paymentId: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.rentPayment.updateMany({
      where: { id: paymentId, voidedAt: null },
      data: { voidedAt: new Date(), voidReason: reason, voidedById: actorId },
    });
    if (result.count === 0) return false;

    await tx.auditLog.create({
      data: { actorId, entity: "RENT_PAYMENT", entityId: paymentId, action: "PAYMENT_VOIDED", details: { reason } },
      select: { id: true },
    });
    return true;
  });
}
