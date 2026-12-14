import { randomBytes } from "node:crypto";
import { ConflictError, NotFoundError } from "../../lib/app-error";
import { dateFromDateOnly } from "../../lib/date-only";
import { todayInDhaka } from "../../lib/dhaka-time";
import { isUniqueViolation } from "../../lib/prisma-errors";
import { formatPayment, getCharge, getChargeSummary } from "../rent-charges/rent-charges.service";
import { assertPaymentFits } from "../rent-charges/rent-charges.rules";
import {
  createPaymentWithAudit,
  findPaymentBasics,
  findTenantLanguageOfCharge,
  voidPaymentWithAudit,
} from "./rent-payments.repository";
import { assertNotInFuture } from "./rent-payments.rules";
import type { RecordPaymentBody, VoidPaymentBody } from "./rent-payments.validation";

// A long random text. It opens the receipt without logging in, so it must be impossible to guess.
export function newReceiptToken() {
  return randomBytes(32).toString("base64url");
}

// Partial payments are fine. Paying more than what is left for the month is refused.
export async function recordPayment(actorId: string, body: RecordPaymentBody) {
  const paidOn = body.paidOn ?? todayInDhaka();
  assertNotInFuture(paidOn, todayInDhaka());
  const receiptLanguage = body.receiptLanguage ?? (await tenantLanguageOfCharge(body.rentChargeId));

  const payment = await savePayment(actorId, {
    rentChargeId: body.rentChargeId,
    amount: body.amount,
    source: body.source,
    paidOn: dateFromDateOnly(paidOn),
    transactionRef: body.transactionRef ?? null,
    note: body.note ?? null,
    receiptToken: newReceiptToken(),
    receiptLanguage,
  });

  return { payment: formatPayment(payment), charge: await getChargeSummary(body.rentChargeId) };
}

// Without a chosen language, the receipt is in the tenant's language
async function tenantLanguageOfCharge(rentChargeId: string) {
  const charge = await findTenantLanguageOfCharge(rentChargeId);
  if (!charge) {
    throw new NotFoundError("Rent charge not found");
  }
  return charge.tenancy.language;
}

// A wrong payment is never deleted. It is voided with a reason, stays in the history and stops counting.
// Voiding a payment made from the advance undoes "Adjust from advance": the advance is HELD again.
export async function voidPayment(actorId: string, id: string, body: VoidPaymentBody) {
  const payment = await findPaymentBasics(id);
  if (!payment) {
    throw new NotFoundError("Payment not found");
  }
  const reopenAdvanceOf = payment.source === "ADVANCE_ADJUSTMENT" ? payment.rentCharge.tenancyId : null;
  if (payment.voidedAt !== null || !(await voidPaymentWithAudit(actorId, id, body.reason, reopenAdvanceOf))) {
    throw new ConflictError("This payment is already voided");
  }
  return getCharge(payment.rentChargeId);
}

async function savePayment(actorId: string, payment: Parameters<typeof createPaymentWithAudit>[1]) {
  try {
    const saved = await createPaymentWithAudit(actorId, payment, (current) => assertPaymentFits(current, payment.amount));
    if (!saved) {
      throw new NotFoundError("Rent charge not found");
    }
    return saved;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("This TrxID is already recorded for this month");
    }
    throw error;
  }
}
