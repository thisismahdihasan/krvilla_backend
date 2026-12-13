import type { AdvanceStatus } from "../../generated/prisma/enums";
import { BadRequestError, ConflictError } from "../../lib/app-error";

// Advance rules, kept free of the database so they are easy to test.

type TenancyForAdvance = {
  status: "ACTIVE" | "LEFT";
  mainTenancyId: string | null;
};

// Only a main tenant who lives here pays us an advance. A sublet tenant pays the main tenant.
export function assertCanRecordAdvance(tenancy: TenancyForAdvance) {
  if (tenancy.mainTenancyId !== null) {
    throw new BadRequestError("A sublet tenant pays the main tenant, so their advance is not recorded here");
  }
  if (tenancy.status !== "ACTIVE") {
    throw new ConflictError("This tenant has left, so a new advance cannot be recorded");
  }
}

// An advance is adjusted, forfeited or fixed only once, while we still hold it
export function assertAdvanceHeld(status: AdvanceStatus) {
  if (status === "ADJUSTED") {
    throw new ConflictError("This advance is already adjusted. Void its rent payment first to undo it.");
  }
  if (status === "FORFEITED") {
    throw new ConflictError("This advance is already forfeited");
  }
  if (status === "REFUNDED") {
    throw new ConflictError("This advance is already given back");
  }
}

export type AdjustmentPlan = {
  // Taka of the advance that pays the month's rent
  usedAmount: number;
  // Money given back to the tenant, or null when nothing is given back
  refund: { amount: number; on: Date } | null;
  // What we keep from the leftover (needs a note)
  keptAmount: number;
};

type AdjustmentRequest = {
  refundAmount?: number;
  refundedOn: Date;
  note?: string;
};

// The advance pays as much of the month as it can, never more than what is left of the month.
// Advance 9000, month 8500: 8500 pays the rent and 500 is given back (or kept, with a note).
// Advance 8000, month 8500: 8000 pays the rent and the tenant still owes 500.
export function planAdjustment(advanceAmount: number, monthRemaining: number, request: AdjustmentRequest): AdjustmentPlan {
  if (monthRemaining <= 0) {
    throw new ConflictError("This month is already fully paid, so the advance cannot pay it");
  }

  const usedAmount = Math.min(advanceAmount, monthRemaining);
  const leftover = advanceAmount - usedAmount;
  const refundAmount = request.refundAmount ?? leftover;

  if (refundAmount > leftover) {
    throw new BadRequestError(
      `Only ${leftover} taka of the advance is left after the rent, so ${refundAmount} taka cannot be given back`,
    );
  }

  const keptAmount = leftover - refundAmount;
  if (keptAmount > 0 && !request.note) {
    throw new BadRequestError(`${keptAmount} taka of the advance is kept, not given back. Write a note saying why.`);
  }

  return {
    usedAmount,
    refund: refundAmount > 0 ? { amount: refundAmount, on: request.refundedOn } : null,
    keptAmount,
  };
}

export type RefundPlan = {
  refundAmount: number;
  // What we keep from the advance (needs a note)
  keptAmount: number;
};

// The "Refund advance" button: the tenant paid the last month's rent as usual, so the advance goes back.
// The whole advance goes back unless the admin gives back less, and keeping part of it needs a note.
// Advance 9000, refund left empty: 9000 back. Refund 8000: 1000 kept, with a note saying why.
export function planRefund(advanceAmount: number, request: { refundAmount?: number; note?: string }): RefundPlan {
  const refundAmount = request.refundAmount ?? advanceAmount;

  if (refundAmount > advanceAmount) {
    throw new BadRequestError(`The advance is ${advanceAmount} taka, so ${refundAmount} taka cannot be given back`);
  }

  const keptAmount = advanceAmount - refundAmount;
  if (keptAmount > 0 && !request.note) {
    throw new BadRequestError(`${keptAmount} taka of the advance is kept, not given back. Write a note saying why.`);
  }

  return { refundAmount, keptAmount };
}

// Only a refund or a forfeit is voided this way. An adjustment is undone by voiding its rent payment.
export function assertCanVoidSettlement(status: AdvanceStatus, voiding: "REFUNDED" | "FORFEITED") {
  if (status === voiding) return;
  if (status === "ADJUSTED") {
    throw new ConflictError("This advance was adjusted. Void its rent payment instead.");
  }
  throw new ConflictError(voiding === "REFUNDED" ? "This advance has no refund to void" : "This advance is not forfeited");
}
