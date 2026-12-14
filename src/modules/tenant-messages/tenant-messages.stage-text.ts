import type { ReceiptLanguage } from "../../generated/prisma/enums";
import { daysBetween } from "../../lib/date-only";
import { formatDayMonth, formatMonth, formatTaka } from "../receipts/receipt-text";
import type { MessageItem } from "./tenant-messages.rules";
import { bold, DIVIDER, itemLabel, type MessageTenant, opening, WORDS } from "./tenant-messages.text";

// The follow-up messages: a friendly reminder before the last day, and a polite but firm one after it.
// The first message of the month and the receipt are in tenant-messages.text.ts.
//
// Reminder (8th):                                  Overdue (13th):
//   একটু মনে করিয়ে দিচ্ছি, ডিসেম্বর ২০২৬ মাসের      ডিসেম্বর ২০২৬ মাসের বিল পরিশোধের সময় (১০ ডিসেম্বর)
//   বিল এখনো বাকি আছে, ফ্ল্যাট 2A:                    পার হয়ে গেছে, ফ্ল্যাট 2A:
//   ...items, total...                               ...items, *মোট বাকি*...
//   পরিশোধের শেষ তারিখ ১০ ডিসেম্বর, আর ২ দিন বাকি।   অনুগ্রহ করে দ্রুত পরিশোধ করুন।
//   ইতিমধ্যে পরিশোধ করে থাকলে মেসেজটি এড়িয়ে যান।    কোনো সমস্যা থাকলে আমাদের জানান।

type StageWords = {
  reminderHeading: (month: string, flat: string) => string;
  overdueHeading: (month: string, lastDay: string, flat: string) => string;
  electricityReminderHeading: (flat: string) => string;
  totalDue: string;
  payByDate: (day: string) => string;
  lastDayIn: (lastDay: string, daysLeft: string) => string;
  lastDayToday: (lastDay: string) => string;
  ignoreIfPaid: string;
  letUsKnow: string;
  lateFee: string;
};

const STAGE_WORDS: Record<ReceiptLanguage, StageWords> = {
  BN: {
    reminderHeading: (month, flat) => `একটু মনে করিয়ে দিচ্ছি, ${month} মাসের বিল এখনো বাকি আছে, ফ্ল্যাট ${flat}:`,
    overdueHeading: (month, lastDay, flat) =>
      `${month} মাসের বিল পরিশোধের সময় (${lastDay}) পার হয়ে গেছে, ফ্ল্যাট ${flat}:`,
    electricityReminderHeading: (flat) => `একটু মনে করিয়ে দিচ্ছি, বিদ্যুৎ বিল এখনো বাকি আছে, ফ্ল্যাট ${flat}:`,
    totalDue: "মোট বাকি",
    payByDate: (day) => `পরিশোধের শেষ তারিখ ${day}। অনুগ্রহ করে এর মধ্যে পরিশোধ করুন।`,
    lastDayIn: (lastDay, daysLeft) => `পরিশোধের শেষ তারিখ ${lastDay}, আর ${daysLeft} দিন বাকি।`,
    lastDayToday: (lastDay) => `পরিশোধের শেষ তারিখ আজ, ${lastDay}।`,
    ignoreIfPaid: "ইতিমধ্যে পরিশোধ করে থাকলে মেসেজটি এড়িয়ে যান।",
    letUsKnow: "কোনো সমস্যা থাকলে আমাদের জানান।",
    lateFee: "এর পরে পরিশোধ করলে বিলম্ব মাশুল যোগ হতে পারে।",
  },
  EN: {
    reminderHeading: (month, flat) => `A gentle reminder: the ${month} bill is still unpaid, Flat ${flat}:`,
    overdueHeading: (month, lastDay, flat) => `The time to pay the ${month} bill (${lastDay}) has passed, Flat ${flat}:`,
    electricityReminderHeading: (flat) => `A gentle reminder: the electricity bill is still unpaid, Flat ${flat}:`,
    totalDue: "Total due",
    payByDate: (day) => `Please pay by ${day}.`,
    lastDayIn: (lastDay, daysLeft) => `The last day to pay is ${lastDay}, ${daysLeft} ${daysLeft === "1" ? "day" : "days"} left.`,
    lastDayToday: (lastDay) => `The last day to pay is today, ${lastDay}.`,
    ignoreIfPaid: "If you have already paid, please ignore this message.",
    letUsKnow: "If there is any problem, please let us know.",
    lateFee: "If paid after this date, a late fee may be added.",
  },
};

function numberText(language: ReceiptLanguage, value: number): string {
  return new Intl.NumberFormat(language === "BN" ? "bn-BD" : "en-IN").format(value);
}

function itemLines(language: ReceiptLanguage, items: MessageItem[], month: string): string[] {
  return items.map((item) => `${itemLabel(language, item, month)}: ${formatTaka(language, item.amount)}`);
}

// "The last day is ..., 2 days left", or "today" on the day itself.
// Once the day has passed there is nothing to count down, so it asks to pay soon.
// withLateFee adds the late fee warning right under the last day (electricity only, because Palli Bidyut charges one).
export function lastDayLines(language: ReceiptLanguage, lastDay: string, today: string, withLateFee = false): string[] {
  const words = STAGE_WORDS[language];
  const daysLeft = daysBetween(today, lastDay);
  if (daysLeft < 0) return [WORDS[language].paySoon];
  const line =
    daysLeft === 0
      ? words.lastDayToday(formatDayMonth(language, lastDay))
      : words.lastDayIn(formatDayMonth(language, lastDay), numberText(language, daysLeft));
  return withLateFee ? [line, words.lateFee, words.ignoreIfPaid] : [line, words.ignoreIfPaid];
}

// The 8th: the month's bill is still unpaid, with the days left until the last day (the 10th).
// lastDay and today are days like "2026-12-10".
export function rentReminderText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  items: MessageItem[],
  total: number,
  lastDay: string,
  today: string,
): string {
  const words = WORDS[language];
  return [
    ...opening(language, tenant, STAGE_WORDS[language].reminderHeading(formatMonth(language, month), tenant.flatCode)),
    ...itemLines(language, items, month),
    DIVIDER,
    bold(`${words.total}: ${formatTaka(language, total)}`),
    "",
    ...lastDayLines(language, lastDay, today),
    words.thanks,
    words.footer,
  ].join("\n");
}

// The 13th: the last day has passed. Polite, but it asks to pay soon and to say if there is a problem.
export function rentOverdueText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  items: MessageItem[],
  total: number,
  lastDay: string,
): string {
  const words = WORDS[language];
  const stage = STAGE_WORDS[language];
  const heading = stage.overdueHeading(formatMonth(language, month), formatDayMonth(language, lastDay), tenant.flatCode);
  return [
    ...opening(language, tenant, heading),
    ...itemLines(language, items, month),
    DIVIDER,
    bold(`${stage.totalDue}: ${formatTaka(language, total)}`),
    "",
    `${words.paySoon} ${stage.letUsKnow}`,
    words.thanks,
    words.footer,
  ].join("\n");
}

// The electricity bill when it is entered. The tenant sees only the tenant's last day
// (a few days before Palli Bidyut's own last date), never Palli Bidyut's date.
export function electricityNewText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  amount: number,
  tenantDeadline: string,
  today: string,
): string {
  const words = WORDS[language];
  const item: MessageItem = { type: "ELECTRICITY", month, amount };
  // Before the last day: the date, and the late fee warning under it. After it: just "please pay soon".
  const deadlinePassed = daysBetween(today, tenantDeadline) < 0;
  const payLines = deadlinePassed
    ? [words.paySoon]
    : [STAGE_WORDS[language].payByDate(formatDayMonth(language, tenantDeadline)), STAGE_WORDS[language].lateFee];
  return [
    ...opening(language, tenant, words.billHeading(formatMonth(language, month), tenant.flatCode)),
    ...itemLines(language, [item], month),
    DIVIDER,
    bold(`${words.total}: ${formatTaka(language, amount)}`),
    "",
    ...payLines,
    words.thanks,
    words.footer,
  ].join("\n");
}

// A few days before the tenant's last day, if the electricity bill is still unpaid
export function electricityReminderText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  amount: number,
  tenantDeadline: string,
  today: string,
): string {
  const words = WORDS[language];
  const item: MessageItem = { type: "ELECTRICITY", month, amount };
  return [
    ...opening(language, tenant, STAGE_WORDS[language].electricityReminderHeading(tenant.flatCode)),
    // An empty message month, so the line always shows the bill's month: "বিদ্যুৎ বিল (নভেম্বর ২০২৬)"
    bold(`${itemLabel(language, item, "")}: ${formatTaka(language, amount)}`),
    "",
    ...lastDayLines(language, tenantDeadline, today, true),
    words.thanks,
    words.footer,
  ].join("\n");
}
