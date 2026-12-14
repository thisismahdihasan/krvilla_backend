import { ConflictError, NotFoundError } from "../../lib/app-error";
import { dateFromDateOnly } from "../../lib/date-only";
import { todayInDhaka } from "../../lib/dhaka-time";
import { isUniqueViolation } from "../../lib/prisma-errors";
import { assertNotInFuture } from "../rent-payments/rent-payments.rules";
import { findBillPaymentBasics, payBillWithAudit, voidBillPaymentWithAudit } from "./utility-bills.payment.repository";
import { assertCanPay } from "./utility-bills.rules";
import { getBill } from "./utility-bills.service";
import type { PayBillBody, VoidBillPaymentBody } from "./utility-bills.validation";

// Marks a bill paid, always for its whole amount. There are no part payments and no receipt for bills.
export async function payBill(actorId: string, billId: string, body: PayBillBody) {
  const paidOn = body.paidOn ?? todayInDhaka();
  assertNotInFuture(paidOn, todayInDhaka());

  const payment = {
    source: body.source,
    paidOn: dateFromDateOnly(paidOn),
    transactionRef: body.transactionRef ?? null,
    note: body.note ?? null,
  };
  try {
    const found = await payBillWithAudit(actorId, billId, payment, assertCanPay);
    if (!found) {
      throw new NotFoundError("Bill not found");
    }
  } catch (error) {
    // Another admin marked the same bill paid at the same moment. The database kept only one.
    if (isUniqueViolation(error)) {
      throw new ConflictError("This bill was just marked paid by someone else");
    }
    throw error;
  }
  return getBill(billId);
}

// A wrong "paid" mark is never deleted. It is voided with a reason, stays in the history,
// and the bill is unpaid again.
export async function voidBillPayment(actorId: string, paymentId: string, body: VoidBillPaymentBody) {
  const payment = await findBillPaymentBasics(paymentId);
  if (!payment) {
    throw new NotFoundError("Bill payment not found");
  }
  if (payment.voidedAt !== null || !(await voidBillPaymentWithAudit(actorId, paymentId, body.reason))) {
    throw new ConflictError("This bill payment is already voided");
  }
  return getBill(payment.utilityBillId);
}
