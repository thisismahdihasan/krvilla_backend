import { BadRequestError, ConflictError, NotFoundError } from "../../lib/app-error";
import { assertNotAfterToday, dateFromDateOnly, dateOnlyFromDate } from "../../lib/date-only";
import { todayInDhaka } from "../../lib/dhaka-time";
import { isUniqueViolation } from "../../lib/prisma-errors";
import { formatPayment, getChargeSummary } from "../rent-charges/rent-charges.service";
import { monthStart } from "../rent-charges/rent-charges.rules";
import { newReceiptToken } from "../rent-payments/rent-payments.service";
import { describeChanges } from "../tenancies/tenancies.rules";
import { adjustAdvanceWithAudit } from "./advances.adjust.repository";
import {
  createAdvanceWithAudit,
  findAdvance,
  findChargeIdOfMonth,
  findTenancyForAdvance,
  fixAdvanceWithAudit,
  forfeitAdvanceWithAudit,
  refundAdvanceWithAudit,
  sumAdvanceUsedForRent,
} from "./advances.repository";
import { assertAdvanceHeld, assertCanRecordAdvance, planAdjustment, planRefund } from "./advances.rules";
import type {
  AdjustAdvanceBody,
  FixAdvanceBody,
  ForfeitAdvanceBody,
  RecordAdvanceBody,
  RefundAdvanceBody,
} from "./advances.validation";

type AdvanceRow = NonNullable<Awaited<ReturnType<typeof findAdvance>>>;

// null when the tenant has no advance recorded
export async function getAdvance(tenancyId: string) {
  await findTenancyOrThrow(tenancyId);
  const advance = await findAdvance(tenancyId);
  return advance ? formatAdvance(advance, await sumAdvanceUsedForRent(tenancyId)) : null;
}

export async function recordAdvance(actorId: string, tenancyId: string, body: RecordAdvanceBody) {
  assertCanRecordAdvance(await findTenancyOrThrow(tenancyId));
  assertNotAfterToday("The advance day", body.receivedOn, todayInDhaka());

  try {
    const advance = await createAdvanceWithAudit(actorId, {
      tenancyId,
      amount: body.amount,
      receivedOn: dateFromDateOnly(body.receivedOn),
      note: body.note ?? null,
    });
    return formatAdvance(advance, 0);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("This tenant already has an advance. Fix it instead of adding another.");
    }
    throw error;
  }
}

// For a typing mistake, while the advance is still HELD. The old and new values and the reason are logged.
export async function fixAdvance(actorId: string, tenancyId: string, body: FixAdvanceBody) {
  const advance = await findAdvanceOrThrow(tenancyId);
  assertAdvanceHeld(advance.status);
  if (body.receivedOn) {
    assertNotAfterToday("The advance day", body.receivedOn, todayInDhaka());
  }

  const before = { amount: advance.amount, receivedOn: dateOnlyFromDate(advance.receivedOn), note: advance.note };
  const after = {
    amount: body.amount ?? before.amount,
    receivedOn: body.receivedOn ?? before.receivedOn,
    note: body.note === undefined ? before.note : body.note,
  };
  const changes = describeChanges(before, after);
  if (Object.keys(changes).length === 0) {
    throw new BadRequestError("Nothing changed");
  }

  const fixed = await fixAdvanceWithAudit(
    actorId,
    advance.id,
    { amount: after.amount, receivedOn: dateFromDateOnly(after.receivedOn), note: after.note },
    { ...changes, reason: body.reason },
  );
  if (!fixed) {
    throw new ConflictError("This advance was just adjusted or forfeited, so it cannot be changed");
  }
  return getAdvance(tenancyId);
}

// The "Adjust from advance" button. The advance pays (part of) the month's rent as one payment with its own
// receipt ("Adjusted from advance"). Any leftover is given back, unless the admin keeps part of it with a note.
export async function adjustAdvance(actorId: string, tenancyId: string, body: AdjustAdvanceBody) {
  const today = todayInDhaka();
  const adjustedOn = body.adjustedOn ?? today;
  const refundedOn = body.refundedOn ?? adjustedOn;
  assertNotAfterToday("The adjustment day", adjustedOn, today);
  assertNotAfterToday("The refund day", refundedOn, today);

  assertAdvanceHeld((await findAdvanceOrThrow(tenancyId)).status);
  const charge = await findChargeIdOfMonth(tenancyId, monthStart(body.month));
  if (!charge) {
    throw new NotFoundError(`This tenant has no rent charge for ${body.month}. Generate that month's rent first.`);
  }

  const payment = await adjustAdvanceWithAudit(
    actorId,
    {
      tenancyId,
      rentChargeId: charge.id,
      adjustedOn: dateFromDateOnly(adjustedOn),
      note: body.note ?? null,
      receiptToken: newReceiptToken(),
      receiptLanguage: body.receiptLanguage,
    },
    (advance, month) => {
      assertAdvanceHeld(advance.status);
      return planAdjustment(advance.amount, month.amountDue - month.paidTotal, {
        refundAmount: body.refundAmount,
        refundedOn: dateFromDateOnly(refundedOn),
        note: body.note,
      });
    },
  );
  if (!payment) {
    throw new NotFoundError("The advance or the rent charge was not found");
  }

  return {
    advance: await getAdvance(tenancyId),
    payment: formatPayment(payment),
    charge: await getChargeSummary(charge.id),
  };
}

// Leaves without notice: we keep the advance. The month's rent was already paid as usual.
export async function forfeitAdvance(actorId: string, tenancyId: string, body: ForfeitAdvanceBody) {
  const forfeitedOn = body.forfeitedOn ?? todayInDhaka();
  assertNotAfterToday("The forfeit day", forfeitedOn, todayInDhaka());

  const advance = await findAdvanceOrThrow(tenancyId);
  assertAdvanceHeld(advance.status);
  const forfeited = await forfeitAdvanceWithAudit(actorId, advance.id, {
    reason: body.reason,
    forfeitedOn: dateFromDateOnly(forfeitedOn),
  });
  if (!forfeited) {
    throw new ConflictError("This advance was just adjusted or forfeited by someone else");
  }
  return getAdvance(tenancyId);
}

// The tenant paid the last month's rent as usual, so the advance is given back: all of it, or less with a note.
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

async function findTenancyOrThrow(tenancyId: string) {
  const tenancy = await findTenancyForAdvance(tenancyId);
  if (!tenancy) {
    throw new NotFoundError("Tenant not found");
  }
  return tenancy;
}

async function findAdvanceOrThrow(tenancyId: string) {
  await findTenancyOrThrow(tenancyId);
  const advance = await findAdvance(tenancyId);
  if (!advance) {
    throw new NotFoundError("This tenant has no advance recorded");
  }
  return advance;
}

function formatAdvance(row: AdvanceRow, usedForRent: number) {
  const { receivedOn, settledOn, refundAmount, refundedOn, ...rest } = row;
  return {
    ...rest,
    receivedOn: dateOnlyFromDate(receivedOn),
    settledOn: settledOn ? dateOnlyFromDate(settledOn) : null,
    usedForRent,
    refund: refundAmount !== null && refundedOn ? { amount: refundAmount, on: dateOnlyFromDate(refundedOn) } : null,
  };
}
