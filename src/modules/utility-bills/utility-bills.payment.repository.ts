import type { PaymentSource } from "../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { type BillState, lockBillAndReadState } from "./utility-bills.repository";

export type NewBillPayment = {
  source: PaymentSource;
  paidOn: Date;
  transactionRef: string | null;
  note: string | null;
};

// Marks the bill paid for its whole amount. checkPayment runs while the bill's row is locked
// and throws to stop the payment. Returns false when the bill does not exist.
export function payBillWithAudit(
  actorId: string,
  billId: string,
  payment: NewBillPayment,
  checkPayment: (current: BillState) => void,
) {
  return prisma.$transaction(async (tx) => {
    const current = await lockBillAndReadState(tx, billId);
    if (!current) return false;
    checkPayment(current);

    const created = await tx.utilityBillPayment.create({
      data: { ...payment, utilityBillId: billId, amount: current.amount, recordedById: actorId },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        entity: "UTILITY_BILL_PAYMENT",
        entityId: created.id,
        action: "CREATED",
        details: { utilityBillId: billId, amount: current.amount, source: payment.source },
      },
      select: { id: true },
    });
    return true;
  });
}

export function findBillPaymentBasics(id: string) {
  return prisma.utilityBillPayment.findUnique({ where: { id }, select: { utilityBillId: true, voidedAt: true } });
}

// Marks the payment as voided, only if it is not voided yet. The row itself stays and the bill is unpaid again.
// Returns false when someone else voided it first.
export function voidBillPaymentWithAudit(actorId: string, paymentId: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.utilityBillPayment.updateMany({
      where: { id: paymentId, voidedAt: null },
      data: { voidedAt: new Date(), voidReason: reason, voidedById: actorId },
    });
    if (result.count === 0) return false;

    await tx.auditLog.create({
      data: { actorId, entity: "UTILITY_BILL_PAYMENT", entityId: paymentId, action: "PAYMENT_VOIDED", details: { reason } },
      select: { id: true },
    });
    return true;
  });
}
