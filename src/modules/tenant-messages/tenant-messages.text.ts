import type { Gender, ReceiptLanguage, UtilityType } from "../../generated/prisma/enums";
import { formatMonth, formatTaka, RECEIPT_WORDS } from "../receipts/receipt-text";
import type { MessageItem, MessageItemType } from "./tenant-messages.rules";

// Every word of the messages sent to tenants on WhatsApp or Imo, in both languages.
// Amounts and month names use the same formatting as the receipts (Bangla digits in Bangla).
//
// Each message is laid out like a small bill, so it looks neat on the tenant's phone:
//
//   *কে.আর ভিলা*                          <- bold header (WhatsApp shows *text* in bold)
//   আসসালামু আলাইকুম, করিম ভাই।           <- ভাই or আপু from the tenant's gender
//
//   ডিসেম্বর ২০২৬ | ফ্ল্যাট 2A
//
//   বাসা ভাড়া: ৳ ৮,৫০০
//   ময়লার বিল: ৳ ১০০
//   বিদ্যুৎ বিল (নভেম্বর ২০২৬): ৳ ১,১০০    <- an item from another month shows its month
//   ━━━━━━━━━━
//   *মোট: ৳ ৯,৭০০*
//
//   ৮ তারিখের মধ্যে বিলটা দিয়ে দেবেন।
//
//   ধন্যবাদ।
//   কে.আর ভিলা | 01880230924               <- English digits, so WhatsApp lets the tenant tap to call

type MessageWords = {
  greeting: (name: string, gender: Gender | null) => string;
  heading: (month: string, flat: string) => string;
  items: Record<MessageItemType, string>;
  total: string;
  received: string;
  adjusted: string;
  receipt: string;
  payBy: (day: string) => string;
  paySoon: string;
  thanks: string;
  footer: string;
};

// "করিম ভাই" for a man, "সালমা আপু" for a woman
const BANGLA_TITLES: Record<Gender, string> = { MALE: "ভাই", FEMALE: "আপু" };

// With no gender saved, only the salam, with no name, so nobody is called the wrong one
function banglaGreeting(name: string, gender: Gender | null): string {
  if (gender === null) return "আসসালামু আলাইকুম।";
  return `আসসালামু আলাইকুম, ${name} ${BANGLA_TITLES[gender]}।`;
}

export const WORDS: Record<ReceiptLanguage, MessageWords> = {
  BN: {
    greeting: banglaGreeting,
    heading: (month, flat) => `${month} | ফ্ল্যাট ${flat}`,
    items: { RENT: "বাসা ভাড়া", WASTE: "ময়লার বিল", WIFI: "ওয়াইফাই বিল", ELECTRICITY: "বিদ্যুৎ বিল" },
    total: "মোট",
    received: "বিল বাবদ পেয়েছি",
    adjusted: "অগ্রিম থেকে নেওয়া হয়েছে",
    receipt: "আপনার রসিদ:",
    payBy: (day) => `${day} তারিখের মধ্যে বিলটা দিয়ে দেবেন।`,
    paySoon: "বিলটা যত তাড়াতাড়ি সম্ভব দিয়ে দেবেন।",
    thanks: "ধন্যবাদ।",
    // The same mobile number as the receipt header
    footer: "কে.আর ভিলা | 01880230924",
  },
  EN: {
    greeting: (name) => `Dear ${name},`,
    heading: (month, flat) => `${month} | Flat ${flat}`,
    items: { RENT: "Rent", WASTE: "Waste collection", WIFI: "Wi-Fi", ELECTRICITY: "Electricity" },
    total: "Total",
    received: "Payment received",
    adjusted: "Deducted from advance",
    receipt: "Your receipt:",
    payBy: (day) => `Please make the payment by the ${day}.`,
    paySoon: "Please make the payment as soon as possible.",
    thanks: "Thank you.",
    footer: "K.R Villa | 01880230924",
  },
};

export const DIVIDER = "━━━━━━━━━━";

// WhatsApp shows text between two stars in bold
export function bold(text: string): string {
  return `*${text}*`;
}

// Who the message is for, and where they live. Bangla messages use the Bangla name when one was saved.
export type MessageTenant = { nameEn: string; nameBn: string | null; gender: Gender | null; flatCode: string };

function tenantName(language: ReceiptLanguage, tenant: MessageTenant): string {
  return language === "BN" ? (tenant.nameBn ?? tenant.nameEn) : tenant.nameEn;
}

// The top of every message: the house name in bold, the greeting, then the first line on its own
// (usually "ডিসেম্বর ২০২৬ | ফ্ল্যাট 2A"), with empty lines around it so the amounts stand apart.
export function opening(language: ReceiptLanguage, tenant: MessageTenant, firstLine: string): string[] {
  const greeting = WORDS[language].greeting(tenantName(language, tenant), tenant.gender);
  return [bold(RECEIPT_WORDS[language].house), greeting, "", firstLine, ""];
}

// The end of every message: an empty line, "ধন্যবাদ।" and the house name with the mobile number
export function closing(language: ReceiptLanguage): string[] {
  return ["", WORDS[language].thanks, WORDS[language].footer];
}

// The month and flat line at the top of most messages: "ডিসেম্বর ২০২৬ | ফ্ল্যাট 2A"
export function monthAndFlat(language: ReceiptLanguage, month: string, flatCode: string): string {
  return WORDS[language].heading(formatMonth(language, month), flatCode);
}

// The last day to pay as it is written in the message. BN: "৮", EN: "8th"
function dueDayText(language: ReceiptLanguage, day: number): string {
  if (language === "BN") {
    return new Intl.NumberFormat("bn-BD").format(day);
  }
  return englishOrdinal(day);
}

// 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th ... 21st
function englishOrdinal(day: number): string {
  if (day % 100 >= 11 && day % 100 <= 13) return `${day}th`;
  const suffixes: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" };
  return `${day}${suffixes[day % 10] ?? "th"}`;
}

// One "name: amount" line per item
export function itemLines(language: ReceiptLanguage, items: MessageItem[], messageMonth: string): string[] {
  return items.map((item) => `${itemLabel(language, item, messageMonth)}: ${formatTaka(language, item.amount)}`);
}

// An item from another month than the message's month carries its own month,
// like an electricity bill that came a month late: "বিদ্যুৎ বিল (নভেম্বর ২০২৬)"
export function itemLabel(language: ReceiptLanguage, item: MessageItem, messageMonth: string): string {
  const label = WORDS[language].items[item.type];
  return item.month === messageMonth ? label : `${label} (${formatMonth(language, item.month)})`;
}

// Rent, waste and wifi (and unpaid electricity bills when asked for) still unpaid for the month, with the total.
// month is text like "2026-12". payByDay is the month's last day to pay (like 8) while it has not passed:
// then the message asks to pay by that day. Once it has passed it is null, and the message asks to pay soon.
export function monthlyMessageText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  items: MessageItem[],
  total: number,
  payByDay: number | null,
): string {
  const words = WORDS[language];
  return [
    ...opening(language, tenant, monthAndFlat(language, month, tenant.flatCode)),
    ...itemLines(language, items, month),
    DIVIDER,
    bold(`${words.total}: ${formatTaka(language, total)}`),
    "",
    payByDay !== null ? words.payBy(dueDayText(language, payByDay)) : words.paySoon,
    ...closing(language),
  ].join("\n");
}

// One bill on its own, for example the electricity bill once the paper bill arrives after the 15th.
// It has the same layout as the monthly message, with the one bill as its only line.
export function billMessageText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  type: UtilityType,
  amount: number,
  payByDay: number | null,
): string {
  return monthlyMessageText(language, tenant, month, [{ type, month, amount }], amount, payByDay);
}

// After a rent payment: the amount and the receipt link. No "please pay" line, because it was paid.
// Rent taken from the advance says so instead of "received".
export function receiptMessageText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  payment: { amount: number; fromAdvance: boolean; link: string },
): string {
  const words = WORDS[language];
  const label = payment.fromAdvance ? words.adjusted : words.received;

  return [
    ...opening(language, tenant, monthAndFlat(language, month, tenant.flatCode)),
    bold(`${label}: ${formatTaka(language, payment.amount)}`),
    "",
    words.receipt,
    payment.link,
    ...closing(language),
  ].join("\n");
}
