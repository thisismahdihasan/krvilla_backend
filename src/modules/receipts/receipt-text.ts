import type { PaymentSource, ReceiptLanguage } from "../../generated/prisma/enums";
import type { ReceiptStamp } from "./receipts.rules";

// Every word printed on a receipt, in both languages.
// Numbers, dates and month names come from the standard Intl formatting (Bangla digits on Bangla receipts),
// never from translation.

type ReceiptWords = {
  house: string;
  address: string;
  mobile: string;
  title: string;
  receiptNumber: string;
  date: string;
  tenant: string;
  flat: string;
  month: string;
  monthlyRent: string;
  paidBefore: string;
  paidNow: string;
  totalPaid: string;
  remaining: string;
  fullyPaid: string;
  paidBy: string;
  trxId: string;
  sources: Record<PaymentSource, string>;
  footer: string;
  stamps: Record<ReceiptStamp, string>;
  cancelledLine: (date: string, reason: string) => string;
};

export const RECEIPT_WORDS: Record<ReceiptLanguage, ReceiptWords> = {
  BN: {
    house: "কে.আর ভিলা",
    address: "ঠিকানা: পশ্চিম ব্রাহ্মন্দী, নরসিংদী সদর, নরসিংদী",
    mobile: "মোবাইল: ০১৮৮০২৩০৯২৪",
    title: "ভাড়া পরিশোধের রসিদ",
    receiptNumber: "রসিদ নং",
    date: "তারিখ",
    tenant: "ভাড়াটিয়া",
    flat: "ফ্ল্যাট",
    month: "ভাড়ার মাস",
    monthlyRent: "মাসিক ভাড়া",
    paidBefore: "আগে পরিশোধ",
    paidNow: "এই পরিশোধ",
    totalPaid: "মোট পরিশোধ",
    remaining: "বাকি",
    fullyPaid: "সম্পূর্ণ পরিশোধিত",
    paidBy: "পরিশোধের মাধ্যম",
    trxId: "TrxID",
    // "হাতে নগদ" for cash, so it is never mixed up with the Nagad wallet
    sources: { CASH: "হাতে নগদ", BKASH: "বিকাশ", NAGAD: "নগদ (Nagad)", ADVANCE_ADJUSTMENT: "অগ্রিম থেকে সমন্বয়" },
    footer: "কম্পিউটারে তৈরি রসিদ",
    stamps: { PAID: "পরিশোধিত", PARTIAL: "আংশিক", CANCELLED: "বাতিল" },
    cancelledLine: (date, reason) => `এই রসিদ ${date} তারিখে বাতিল করা হয়েছে। কারণ: ${reason}`,
  },
  EN: {
    house: "K.R Villa",
    address: "Address: West Brahmondi, Narsingdi Sadar, Narsingdi",
    mobile: "Mobile : 01880230924",
    title: "Rent Payment Receipt",
    receiptNumber: "Receipt No",
    date: "Date",
    tenant: "Tenant",
    flat: "Flat",
    month: "Rent month",
    monthlyRent: "Monthly rent",
    paidBefore: "Paid before",
    paidNow: "Paid now",
    totalPaid: "Total paid",
    remaining: "Remaining",
    fullyPaid: "Fully paid",
    paidBy: "Paid by",
    trxId: "TrxID",
    sources: { CASH: "Cash", BKASH: "bKash", NAGAD: "Nagad", ADVANCE_ADJUSTMENT: "Adjusted from advance" },
    footer: "Computer-generated receipt",
    stamps: { PAID: "PAID", PARTIAL: "PARTIAL", CANCELLED: "CANCELLED" },
    cancelledLine: (date, reason) => `This receipt was cancelled on ${date}. Reason: ${reason}`,
  },
};

// bn-BD gives Bangla digits. Both use the Bangladeshi grouping: 1,08,500
const NUMBER_LOCALE: Record<ReceiptLanguage, string> = { BN: "bn-BD", EN: "en-IN" };
const DATE_LOCALE: Record<ReceiptLanguage, string> = { BN: "bn-BD", EN: "en-GB" };

// BN: "৳ ৮,৫০০", EN: "Tk 8,500"
export function formatTaka(language: ReceiptLanguage, taka: number): string {
  const amount = new Intl.NumberFormat(NUMBER_LOCALE[language]).format(taka);
  return language === "BN" ? `৳ ${amount}` : `Tk ${amount}`;
}

function dayFormatter(language: ReceiptLanguage, timeZone: string) {
  return new Intl.DateTimeFormat(DATE_LOCALE[language], { day: "numeric", month: "long", year: "numeric", timeZone });
}

// A day like "2026-12-13". BN: "১৩ ডিসেম্বর, ২০২৬", EN: "13 December 2026".
// The day is stored as midnight UTC, so it is read back in UTC to stay the same day.
export function formatDay(language: ReceiptLanguage, day: string): string {
  return dayFormatter(language, "UTC").format(new Date(`${day}T00:00:00.000Z`));
}

// A month like "2026-12". BN: "ডিসেম্বর ২০২৬", EN: "December 2026"
export function formatMonth(language: ReceiptLanguage, month: string): string {
  return new Intl.DateTimeFormat(DATE_LOCALE[language], { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00.000Z`),
  );
}

// A moment in time (like when a payment was voided), shown as its day in Bangladesh
export function formatMomentDay(language: ReceiptLanguage, moment: Date): string {
  return dayFormatter(language, "Asia/Dhaka").format(moment);
}

// A day without its year, for messages. BN: "১০ ডিসেম্বর", EN: "10 December"
export function formatDayMonth(language: ReceiptLanguage, day: string): string {
  return new Intl.DateTimeFormat(DATE_LOCALE[language], { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00.000Z`),
  );
}
