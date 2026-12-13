import { dateOnlyFromDate } from "../../lib/date-only";
import { NotFoundError } from "../../lib/app-error";
import { pdfFirstPageToPng } from "../../lib/pdf/pdf-to-png";
import { monthOf } from "../rent-charges/rent-charges.rules";
import { buildReceiptPdf, type ReceiptData } from "./receipt-pdf";
import { findPaymentForReceipt } from "./receipts.repository";
import { receiptAmounts, receiptNumber } from "./receipts.rules";
import type { ReceiptQuery } from "./receipts.validation";

export async function getReceiptPdf(token: string, query: ReceiptQuery) {
  const receipt = await receiptData(token, query);
  return { fileName: `${receipt.number}.pdf`, pdf: await buildReceiptPdf(receipt) };
}

// The same receipt as a picture, for the receipt page on the website. It is drawn from the PDF, so both look the same.
export async function getReceiptPng(token: string, query: ReceiptQuery) {
  const receipt = await receiptData(token, query);
  const pdf = await buildReceiptPdf(receipt);
  return { fileName: `${receipt.number}.png`, png: await pdfFirstPageToPng(pdf) };
}

// Everything printed on one receipt, found by the token from the link
async function receiptData(token: string, query: ReceiptQuery): Promise<ReceiptData> {
  const payment = await findPaymentForReceipt(token);
  if (!payment) {
    throw new NotFoundError("Receipt not found");
  }

  const { rentCharge } = payment;
  const language = query.lang ?? payment.receiptLanguage;
  // A Bangla receipt uses the Bangla name when one was saved, otherwise the English name
  const tenantName = language === "BN" ? (rentCharge.tenancy.nameBn ?? rentCharge.tenancy.nameEn) : rentCharge.tenancy.nameEn;

  return {
    language,
    number: receiptNumber(payment.id),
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
}
