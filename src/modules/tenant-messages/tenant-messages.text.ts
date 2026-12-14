import type { ReceiptLanguage, UtilityType } from "../../generated/prisma/enums";
import { formatDay, formatMonth, formatTaka, RECEIPT_WORDS } from "../receipts/receipt-text";
import type { MessageItem, MessageItemType } from "./tenant-messages.rules";

// Every word of the messages sent to tenants on WhatsApp or Imo, in both languages.
// Amounts, days and month names use the same formatting as the receipts (Bangla digits in Bangla).
// Kept short and polite, because the admin sends them from their own phone.

type MessageWords = {
  flat: string;
  items: Record<MessageItemType, string>;
  total: string;
  dueHeading: (month: string) => string;
  billLine: (month: string, bill: string, amount: string) => string;
  receivedLine: (month: string, amount: string) => string;
  adjustedLine: (month: string, amount: string) => string;
  receipt: string;
  payBy: (day: string) => string;
  pleasePay: string;
  thanks: string;
};

const WORDS: Record<ReceiptLanguage, MessageWords> = {
  BN: {
    flat: "ফ্ল্যাট",
    items: { RENT: "ভাড়া", WASTE: "ময়লার বিল", WIFI: "ওয়াইফাই বিল", ELECTRICITY: "বিদ্যুৎ বিল" },
    total: "মোট",
    dueHeading: (month) => `${month} মাসের বাকি:`,
    billLine: (month, bill, amount) => `${month} মাসের ${bill}: ${amount}`,
    receivedLine: (month, amount) => `${month} মাসের ভাড়ার ${amount} বুঝে পেয়েছি।`,
    adjustedLine: (month, amount) => `${month} মাসের ভাড়ার ${amount} অগ্রিম থেকে সমন্বয় করা হয়েছে।`,
    receipt: "রসিদ:",
    payBy: (day) => `অনুগ্রহ করে ${day} তারিখের মধ্যে পরিশোধ করুন। ধন্যবাদ।`,
    pleasePay: "অনুগ্রহ করে পরিশোধ করুন। ধন্যবাদ।",
    thanks: "ধন্যবাদ।",
  },
  EN: {
    flat: "Flat",
    items: { RENT: "Rent", WASTE: "Waste bill", WIFI: "Wifi bill", ELECTRICITY: "Electricity bill" },
    total: "Total",
    dueHeading: (month) => `Due for ${month}:`,
    billLine: (month, bill, amount) => `${bill} for ${month}: ${amount}`,
    receivedLine: (month, amount) => `Received ${amount} rent for ${month}.`,
    adjustedLine: (month, amount) => `${amount} rent for ${month} was adjusted from the advance.`,
    receipt: "Receipt:",
    payBy: (day) => `Please pay by ${day}. Thank you.`,
    pleasePay: "Please pay. Thank you.",
    thanks: "Thank you.",
  },
};

// Who the message is for, and where they live. Bangla messages use the Bangla name when one was saved.
export type MessageTenant = { nameEn: string; nameBn: string | null; flatCode: string };

function tenantName(language: ReceiptLanguage, tenant: MessageTenant): string {
  return language === "BN" ? (tenant.nameBn ?? tenant.nameEn) : tenant.nameEn;
}

// The first two lines of every message: the tenant's name, then the house and flat
function opening(language: ReceiptLanguage, tenant: MessageTenant): string[] {
  return [`${tenantName(language, tenant)},`, `${RECEIPT_WORDS[language].house}, ${WORDS[language].flat} ${tenant.flatCode}`];
}

// Rent, waste and wifi belong to the message's month. An electricity bill can be from an earlier month
// (the paper bill comes a month late), so it carries its own month: "বিদ্যুৎ বিল (নভেম্বর ২০২৬)".
function itemLabel(language: ReceiptLanguage, item: MessageItem): string {
  const label = WORDS[language].items[item.type];
  return item.type === "ELECTRICITY" ? `${label} (${formatMonth(language, item.month)})` : label;
}

// Rent, waste and wifi (and unpaid electricity bills when asked for) still unpaid for the month, with the total.
// month is text like "2026-12", payBy a day like "2026-12-10" or null.
export function monthlyMessageText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  items: MessageItem[],
  total: number,
  payBy: string | null,
): string {
  const words = WORDS[language];
  const itemLines = items.map((item) => `${itemLabel(language, item)}: ${formatTaka(language, item.amount)}`);
  // With one item the total would only repeat it
  const totalLine = items.length > 1 ? [`${words.total}: ${formatTaka(language, total)}`] : [];
  const closing = payBy ? words.payBy(formatDay(language, payBy)) : words.pleasePay;

  return [
    ...opening(language, tenant),
    words.dueHeading(formatMonth(language, month)),
    ...itemLines,
    ...totalLine,
    closing,
  ].join("\n");
}

// One bill on its own, for example the electricity bill once the paper bill arrives after the 15th
export function billMessageText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  type: UtilityType,
  amount: number,
): string {
  const words = WORDS[language];
  return [
    ...opening(language, tenant),
    words.billLine(formatMonth(language, month), words.items[type], formatTaka(language, amount)),
    words.pleasePay,
  ].join("\n");
}

// After a rent payment: the amount and the receipt link
export function receiptMessageText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  payment: { amount: number; fromAdvance: boolean; link: string },
): string {
  const words = WORDS[language];
  const line = payment.fromAdvance ? words.adjustedLine : words.receivedLine;
  return [
    ...opening(language, tenant),
    line(formatMonth(language, month), formatTaka(language, payment.amount)),
    words.receipt,
    payment.link,
    words.thanks,
  ].join("\n");
}
