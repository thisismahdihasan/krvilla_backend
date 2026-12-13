import { prisma } from "../../lib/prisma";

// Queries for "Refund advance"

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
