import { ConflictError } from "../../lib/app-error";
import { assertNotAfterToday, dateFromDateOnly } from "../../lib/date-only";
import { todayInDhaka } from "../../lib/dhaka-time";
import { refundAdvanceWithAudit, voidRefundWithAudit } from "./advances.refund.repository";
import { assertAdvanceHeld, planRefund } from "./advances.rules";
import { findAdvanceOrThrow, getAdvance } from "./advances.service";
import type { RefundAdvanceBody, VoidRefundBody } from "./advances.validation";

// The "Refund advance" button: the tenant paid the last month's rent as usual, so the advance is given back,
// all of it, or less with a note (the rest is kept and shows in the income report).
// It is not rent, so no rent payment or receipt is made. The income report shows it as a refund.
export async function refundAdvance(actorId: string, tenancyId: string, body: RefundAdvanceBody) {
  const refundedOn = body.refundedOn ?? todayInDhaka();
  assertNotAfterToday("The refund day", refundedOn, todayInDhaka());

  const advance = await findAdvanceOrThrow(tenancyId);
  assertAdvanceHeld(advance.status);
  const plan = planRefund(advance.amount, { refundAmount: body.refundAmount, note: body.note });

  const refunded = await refundAdvanceWithAudit(actorId, advance.id, {
    amount: plan.refundAmount,
    refundedOn: dateFromDateOnly(refundedOn),
    note: body.note ?? null,
    keptAmount: plan.keptAmount,
  });
  if (!refunded) {
    throw new ConflictError("This advance was just adjusted, forfeited or given back by someone else");
  }
  return getAdvance(tenancyId);
}

// SUPER_ADMIN only: a refund saved by mistake (wrong amount or wrong tenant) is voided with a reason.
// The advance goes back to HELD, so the right refund (or an adjustment) can be saved again.
export async function voidRefund(actorId: string, tenancyId: string, body: VoidRefundBody) {
  const advance = await findAdvanceOrThrow(tenancyId);
  if (advance.status !== "REFUNDED") {
    throw new ConflictError(
      advance.status === "ADJUSTED"
        ? "This advance was adjusted, not refunded. Void its rent payment instead."
        : "This advance has no refund to void",
    );
  }

  const voided = await voidRefundWithAudit(actorId, advance.id, body.reason);
  if (!voided) {
    throw new ConflictError("This refund was just voided by someone else");
  }
  return getAdvance(tenancyId);
}
