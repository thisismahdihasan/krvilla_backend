import type { AdvanceStatus } from "../../generated/prisma/enums";
import { dateOnlyFromDate } from "../../lib/date-only";
import { prisma } from "../../lib/prisma";

// A refund or a forfeit saved by mistake is voided: the advance goes back to HELD, and its refund and kept amount
// no longer count anywhere. The row is not deleted, and how it was is kept in the audit log with the reason.
// (An adjustment is undone by voiding its rent payment instead.)

type VoidableStatus = Extract<AdvanceStatus, "REFUNDED" | "FORFEITED">;

const voidAction = {
  REFUNDED: "ADVANCE_REFUND_VOIDED",
  FORFEITED: "ADVANCE_FORFEIT_VOIDED",
} as const;

// Returns false when the advance no longer has that status (someone else voided it first)
export function voidSettlementWithAudit(actorId: string, advanceId: string, status: VoidableStatus, reason: string) {
  return prisma.$transaction(async (tx) => {
    const settled = await tx.advance.findUnique({
      where: { id: advanceId },
      select: { status: true, settledOn: true, refundAmount: true, refundedOn: true, keptAmount: true, settledNote: true },
    });
    if (settled?.status !== status) return false;

    const result = await tx.advance.updateMany({
      where: { id: advanceId, status },
      data: { status: "HELD", settledOn: null, refundAmount: null, refundedOn: null, keptAmount: null, settledNote: null },
    });
    if (result.count === 0) return false;

    await tx.auditLog.create({
      data: {
        actorId,
        entity: "ADVANCE",
        entityId: advanceId,
        action: voidAction[status],
        details: {
          reason,
          before: {
            status,
            settledOn: settled.settledOn ? dateOnlyFromDate(settled.settledOn) : null,
            refundAmount: settled.refundAmount,
            refundedOn: settled.refundedOn ? dateOnlyFromDate(settled.refundedOn) : null,
            keptAmount: settled.keptAmount,
            note: settled.settledNote,
          },
        },
      },
      select: { id: true },
    });
    return true;
  });
}
