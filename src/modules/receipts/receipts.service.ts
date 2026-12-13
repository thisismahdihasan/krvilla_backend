import { dateOnlyFromDate } from "../../lib/date-only";
import { NotFoundError } from "../../lib/app-error";
import { monthOf } from "../rent-charges/rent-charges.rules";
import { buildReceiptPdf, type ReceiptData } from "./receipt-pdf";
import { findPaymentForReceipt } from "./receipts.repository";
import { receiptAmounts, receiptNumber } from "./receipts.rules";
import type { ReceiptQuery } from "./receipts.validation";

export async function getReceiptPdf(token: string, query: ReceiptQuery) {
  const payment = await findPaymentForReceipt(token);
  if (!payment) {
    throw new NotFoundError("Receipt not found");
  }

  const { rentCharge } = payment;
  const language = query.lang ?? payment.receiptLanguage;
  const number = receiptNumber(payment.id);
  // A Bangla receipt uses the Bangla name when one was saved, otherwise the English name
  const tenantName = language === "BN" ? (rentCharge.tenancy.nameBn ?? rentCharge.tenancy.nameEn) : rentCharge.tenancy.nameEn;

  const receipt: ReceiptData = {
    language,
    number,
    paidOn: dateOnlyFromDate(payment.paidOn),
    month: monthOf(rentCharge.month),
    tenantName,
    flatCode: rentCharge.tenancy.flat.code,
    amountDue: rentCharge.amountDue,
    amounts: receiptAmounts(rentCharge.amountDue, rentCharge.payments, payment.id),
    source: payment.source,
    transactionRef: payment.transactionRef,
    voided: payment.voidedAt ? { at: payment.voidedAt, reason: payment.voidReason ?? "" } : null,
  };

  return { fileName: `${number}.pdf`, pdf: await buildReceiptPdf(receipt) };
}
