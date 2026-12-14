import type { Gender, ReceiptLanguage, UtilityType } from "../../generated/prisma/enums";
import { RENT_DUE_DAY } from "../rent-charges/rent-charges.rules";
import { formatMonth, formatTaka, RECEIPT_WORDS } from "../receipts/receipt-text";
import type { MessageItem, MessageItemType } from "./tenant-messages.rules";

// Every word of the messages sent to tenants on WhatsApp or Imo, in both languages.
// Amounts and month names use the same formatting as the receipts (Bangla digits in Bangla).
//
// Each message is laid out like a small bill, so it looks neat on the tenant's phone:
//
//   *কে.আর ভিলা*                                    <- bold header (WhatsApp shows *text* in bold)
//   আসসালামু আলাইকুম, করিম ভাই।                     <- ভাই or আপু from the tenant's gender
//   ডিসেম্বর ২০২৬ মাসের বিল, ফ্ল্যাট 2A:
//
//   ভাড়া: ৳ ৮,৫০০
//   ময়লার বিল: ৳ ১০০
//   বিদ্যুৎ বিল (নভেম্বর ২০২৬): ৳ ১,১০০            <- an item from another month shows its month
//   ━━━━━━━━━━
//   *মোট: ৳ ৯,৭০০*
//
//   অনুগ্রহ করে ১০ তারিখের মধ্যে পরিশোধ করুন।
//   ধন্যবাদ।
//   কে.আর ভিলা, মোবাইল: ০১৮৮০২৩০৯২৪

type MessageWords = {
  greeting: (name: string, gender: Gender | null) => string;
  billHeading: (month: string, flat: string) => string;
  rentHeading: (month: string, flat: string) => string;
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

// "করিম ভাই" for a man, "সালমা আপু" for a woman. With no gender saved, the name alone,
// so nobody is called the wrong one.
const BANGLA_TITLES: Record<Gender, string> = { MALE: "ভাই", FEMALE: "আপু" };

function nameWithTitle(name: string, gender: Gender | null): string {
  return gender === null ? name : `${name} ${BANGLA_TITLES[gender]}`;
}

export const WORDS: Record<ReceiptLanguage, MessageWords> = {
  BN: {
    greeting: (name, gender) => `আসসালামু আলাইকুম, ${nameWithTitle(name, gender)}।`,
    billHeading: (month, flat) => `${month} মাসের বিল, ফ্ল্যাট ${flat}:`,
    rentHeading: (month, flat) => `${month} মাসের ভাড়া, ফ্ল্যাট ${flat}:`,
    items: { RENT: "ভাড়া", WASTE: "ময়লার বিল", WIFI: "ওয়াইফাই", ELECTRICITY: "বিদ্যুৎ বিল" },
    total: "মোট",
    received: "বুঝে পেয়েছি",
    adjusted: "অগ্রিম থেকে সমন্বয়",
    receipt: "রসিদ:",
    payBy: (day) => `অনুগ্রহ করে ${day} তারিখের মধ্যে পরিশোধ করুন।`,
    paySoon: "অনুগ্রহ করে দ্রুত পরিশোধ করুন।",
    thanks: "ধন্যবাদ।",
    // The same mobile number as the receipt header
    footer: "কে.আর ভিলা, মোবাইল: ০১৮৮০২৩০৯২৪",
  },
  EN: {
    greeting: (name) => `Dear ${name},`,
    billHeading: (month, flat) => `${month} bill, Flat ${flat}:`,
    rentHeading: (month, flat) => `${month} rent, Flat ${flat}:`,
    items: { RENT: "Rent", WASTE: "Waste bill", WIFI: "Wifi", ELECTRICITY: "Electricity bill" },
    total: "Total",
    received: "Received",
    adjusted: "Adjusted from advance",
    receipt: "Receipt:",
    payBy: (day) => `Please pay by the ${day}.`,
    paySoon: "Please pay as soon as you can.",
    thanks: "Thank you.",
    footer: "K.R Villa, Mobile: 01880230924",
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

// The top of every message: the house name in bold, the greeting, and what the message is about.
// An empty line follows, so the amounts stand apart.
export function opening(language: ReceiptLanguage, tenant: MessageTenant, heading: string): string[] {
  const greeting = WORDS[language].greeting(tenantName(language, tenant), tenant.gender);
  return [bold(RECEIPT_WORDS[language].house), greeting, heading, ""];
}

// The due day as it is written in the message. BN: "১০", EN: "10th"
function dueDayText(language: ReceiptLanguage): string {
  if (language === "BN") {
    return new Intl.NumberFormat("bn-BD").format(RENT_DUE_DAY);
  }
  return englishOrdinal(RENT_DUE_DAY);
}

// 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th ... 21st
function englishOrdinal(day: number): string {
  if (day % 100 >= 11 && day % 100 <= 13) return `${day}th`;
  const suffixes: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" };
  return `${day}${suffixes[day % 10] ?? "th"}`;
}

// An item from another month than the message's month carries its own month,
// like an electricity bill that came a month late: "বিদ্যুৎ বিল (নভেম্বর ২০২৬)"
export function itemLabel(language: ReceiptLanguage, item: MessageItem, messageMonth: string): string {
  const label = WORDS[language].items[item.type];
  return item.month === messageMonth ? label : `${label} (${formatMonth(language, item.month)})`;
}

// Rent, waste and wifi (and unpaid electricity bills when asked for) still unpaid for the month, with the total.
// month is text like "2026-12". beforeDueDay says whether the 10th has not passed yet:
// then the message asks to pay by the 10th, otherwise to pay soon.
export function monthlyMessageText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  items: MessageItem[],
  total: number,
  beforeDueDay: boolean,
): string {
  const words = WORDS[language];
  const itemLines = items.map((item) => `${itemLabel(language, item, month)}: ${formatTaka(language, item.amount)}`);

  return [
    ...opening(language, tenant, words.billHeading(formatMonth(language, month), tenant.flatCode)),
    ...itemLines,
    DIVIDER,
    bold(`${words.total}: ${formatTaka(language, total)}`),
    "",
    beforeDueDay ? words.payBy(dueDayText(language)) : words.paySoon,
    words.thanks,
    words.footer,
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
  beforeDueDay: boolean,
): string {
  return monthlyMessageText(language, tenant, month, [{ type, month, amount }], amount, beforeDueDay);
}

// After a rent payment: the amount and the receipt link. No "please pay" line, because it was paid.
export function receiptMessageText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  payment: { amount: number; fromAdvance: boolean; link: string },
): string {
  const words = WORDS[language];
  const label = payment.fromAdvance ? words.adjusted : words.received;

  return [
    ...opening(language, tenant, words.rentHeading(formatMonth(language, month), tenant.flatCode)),
    bold(`${label}: ${formatTaka(language, payment.amount)}`),
    DIVIDER,
    words.receipt,
    payment.link,
    "",
    words.thanks,
    words.footer,
  ].join("\n");
}
