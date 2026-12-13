import { ConflictError } from "../../lib/app-error";
import { assertCanVoidSettlement } from "./advances.rules";
import { findAdvanceOrThrow, getAdvance } from "./advances.service";
import type { VoidSettlementBody } from "./advances.validation";
import { voidSettlementWithAudit } from "./advances.void.repository";

// SUPER_ADMIN only: a refund saved by mistake (wrong amount or wrong tenant) is voided with a reason.
// The advance goes back to HELD, so the right refund (or an adjustment) can be saved again.
export async function voidRefund(actorId: string, tenancyId: string, body: VoidSettlementBody) {
  const advance = await findAdvanceOrThrow(tenancyId);
  assertCanVoidSettlement(advance.status, "REFUNDED");

  if (!(await voidSettlementWithAudit(actorId, advance.id, "REFUNDED", body.reason))) {
    throw new ConflictError("This refund was just voided by someone else");
  }
  return getAdvance(tenancyId);
}

// SUPER_ADMIN only: "Forfeit" pressed by mistake is voided with a reason.
// The advance goes back to HELD, and the kept amount no longer shows in the income report.
export async function voidForfeit(actorId: string, tenancyId: string, body: VoidSettlementBody) {
  const advance = await findAdvanceOrThrow(tenancyId);
  assertCanVoidSettlement(advance.status, "FORFEITED");

  if (!(await voidSettlementWithAudit(actorId, advance.id, "FORFEITED", body.reason))) {
    throw new ConflictError("This forfeit was just voided by someone else");
  }
  return getAdvance(tenancyId);
}
