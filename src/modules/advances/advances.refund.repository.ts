import { dateOnlyFromDate } from "../../lib/date-only";
import { prisma } from "../../lib/prisma";

// Queries for "Refund advance" and for voiding a wrong refund

// Gives the advance back. Only a HELD advance. Returns false when it was adjusted, forfeited or refunded meanwhile.
export function refundAdvanceWithAudit(
  actorId: string,
  advanceId: string,
  refund: { amount: number; refundedOn: Date; note: string | null; keptAmount: number },
) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.advance.updateMany({
      where: { id: advanceId, status: "HELD" },
      data: {
        status: "REFUNDED",
        settledOn: refund.refundedOn,
        refundAmount: refund.amount,
        refundedOn: refund.refundedOn,
        keptAmount: refund.keptAmount > 0 ? refund.keptAmount : null,
        settledNote: refund.note,
      },
    });
    if (result.count === 0) return false;

    await tx.auditLog.create({
      data: {
        actorId,
        entity: "ADVANCE",
        entityId: advanceId,
        action: "ADVANCE_REFUNDED",
        details: { refundAmount: refund.amount, keptAmount: refund.keptAmount, note: refund.note },
      },
      select: { id: true },
    });
    return true;
  });
}

// A wrong refund: the advance goes back to HELD and the refund no longer counts anywhere.
// The row is not deleted, and the refund as it was is kept in the audit log with the reason.
// Returns false when the advance is no longer REFUNDED (someone else voided it first).
export function voidRefundWithAudit(actorId: string, advanceId: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const refunded = await tx.advance.findUnique({
      where: { id: advanceId },
      select: { status: true, settledOn: true, refundAmount: true, refundedOn: true, keptAmount: true, settledNote: true },
    });
    if (refunded?.status !== "REFUNDED") return false;

    const result = await tx.advance.updateMany({
      where: { id: advanceId, status: "REFUNDED" },
      data: { status: "HELD", settledOn: null, refundAmount: null, refundedOn: null, keptAmount: null, settledNote: null },
    });
    if (result.count === 0) return false;

    await tx.auditLog.create({
      data: {
        actorId,
        entity: "ADVANCE",
        entityId: advanceId,
        action: "ADVANCE_REFUND_VOIDED",
        details: {
          reason,
          before: {
            refundAmount: refunded.refundAmount,
            refundedOn: refunded.refundedOn ? dateOnlyFromDate(refunded.refundedOn) : null,
            keptAmount: refunded.keptAmount,
            note: refunded.settledNote,
          },
        },
      },
      select: { id: true },
    });
    return true;
  });
}
