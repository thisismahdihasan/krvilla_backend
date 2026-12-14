import type { ReceiptLanguage } from "../../generated/prisma/enums";
import { daysBetween } from "../../lib/date-only";
import { formatDayMonth, formatTaka } from "../receipts/receipt-text";
import type { MessageItem } from "./tenant-messages.rules";
import {
  bold,
  closing,
  DIVIDER,
  itemLabel,
  itemLines,
  type MessageTenant,
  monthAndFlat,
  opening,
  WORDS,
} from "./tenant-messages.text";

// The follow-up messages: a friendly reminder before the last day, and a polite but firm one after it,
// and the two electricity messages. The first message of the month and the receipt are in tenant-messages.text.ts.
//
// With the last day on the 8th:
// Reminder (6th):                             Overdue (11th):
//   ডিসেম্বর ২০২৬ | ফ্ল্যাট 2A                  ডিসেম্বর ২০২৬ | ফ্ল্যাট 2A
//
//   এই মাসের বিলটা একটু মনে করিয়ে দিচ্ছি।      বিল দেওয়ার শেষ দিন ছিল ৮ ডিসেম্বর। এখনো বিলটা বাকি আছে।
//
//   ...items, *মোট বাকি*...                     ...items, *মোট বাকি*...
//
//   বিল দেওয়ার শেষ দিন ৮ ডিসেম্বর।            বিলটা আর দেরি না করে দিয়ে দেবেন।
//   আর ২ দিন বাকি।                              কোনো অসুবিধা থাকলে আমাকে জানাবেন।

type StageWords = {
  totalDue: string;
  rentReminderIntro: string;
  // daysLeft comes last, because only English needs it (day or days)
  rentLastDayIn: (lastDay: string, daysText: string, daysLeft: number) => string;
  rentLastDayToday: (lastDay: string) => string;
  overdueIntro: (lastDay: string) => string;
  overdueAsk: string;
  electricityNewIntro: string;
  electricityBill: string;
  deadline: string;
  payBeforeDeadline: string;
  electricityReminderIntro: (flat: string) => string;
  electricityDaysLeft: (daysText: string, daysLeft: number) => string;
  electricityToday: string;
};

const STAGE_WORDS: Record<ReceiptLanguage, StageWords> = {
  BN: {
    totalDue: "মোট বাকি",
    rentReminderIntro: "এই মাসের বিলটা একটু মনে করিয়ে দিচ্ছি।",
    rentLastDayIn: (lastDay, daysText) => `বিল দেওয়ার শেষ দিন ${lastDay}। আর ${daysText} দিন বাকি।`,
    rentLastDayToday: (lastDay) => `আজ ${lastDay}, বিল দেওয়ার শেষ দিন।`,
    overdueIntro: (lastDay) => `বিল দেওয়ার শেষ দিন ছিল ${lastDay}। এখনো বিলটা বাকি আছে।`,
    overdueAsk: "বিলটা আর দেরি না করে দিয়ে দেবেন। কোনো অসুবিধা থাকলে আমাকে জানাবেন।",
    electricityNewIntro: "বিদ্যুৎ বিল এসেছে।",
    electricityBill: "বিদ্যুৎ বিল",
    deadline: "দেওয়ার শেষ দিন",
    payBeforeDeadline: "এর মধ্যে বিলটা দিয়ে দেবেন, যাতে পল্লী বিদ্যুতের বিলম্ব মাশুল না লাগে।",
    electricityReminderIntro: (flat) => `ফ্ল্যাট ${flat}-এর বিদ্যুৎ বিলটা একটু মনে করিয়ে দিচ্ছি।`,
    electricityDaysLeft: (daysText) =>
      `আর ${daysText} দিন বাকি। এর মধ্যে বিলটা দিয়ে দেবেন, যাতে পল্লী বিদ্যুতের বিলম্ব মাশুল না লাগে।`,
    electricityToday: "আজই বিল দেওয়ার শেষ দিন। আজকের মধ্যে বিলটা দিয়ে দেবেন।",
  },
  EN: {
    totalDue: "Total due",
    rentReminderIntro: "Just a quick reminder about this month's bill.",
    rentLastDayIn: (lastDay, daysText, daysLeft) =>
      `Payment is due by ${lastDay}, with ${daysText} ${daysLeft === 1 ? "day" : "days"} left.`,
    rentLastDayToday: (lastDay) => `Today, ${lastDay}, is the last day to pay.`,
    overdueIntro: (lastDay) => `Your bill was due on ${lastDay} and is still unpaid.`,
    overdueAsk: "Please make the payment without further delay. If you're having any difficulties, please let me know.",
    electricityNewIntro: "Your electricity bill is ready.",
    electricityBill: "Electricity bill",
    deadline: "Payment deadline",
    payBeforeDeadline: "Please pay by this date to avoid any late fees from Palli Bidyut.",
    electricityReminderIntro: (flat) => `Just a quick reminder about the electricity bill for Flat ${flat}.`,
    electricityDaysLeft: (daysText, daysLeft) =>
      daysLeft === 1
        ? "There is 1 day left to pay. Please pay on time to avoid any late fees from Palli Bidyut."
        : `There are ${daysText} days left to pay. Please pay on time to avoid any late fees from Palli Bidyut.`,
    electricityToday: "Today is the last day to pay. Please make the payment today.",
  },
};

function numberText(language: ReceiptLanguage, value: number): string {
  return new Intl.NumberFormat(language === "BN" ? "bn-BD" : "en-IN").format(value);
}

// The rent's last-day line: "the last day is ..., 2 days left", or "today is the last day" on the day itself.
// Once the day has passed there is nothing to count down, so it asks to pay soon.
// lastDay and today are days like "2026-12-10".
export function rentLastDayLine(language: ReceiptLanguage, lastDay: string, today: string): string {
  const words = STAGE_WORDS[language];
  const daysLeft = daysBetween(today, lastDay);
  const lastDayText = formatDayMonth(language, lastDay);
  if (daysLeft < 0) return WORDS[language].paySoon;
  if (daysLeft === 0) return words.rentLastDayToday(lastDayText);
  return words.rentLastDayIn(lastDayText, numberText(language, daysLeft), daysLeft);
}

// A friendly reminder a few days before the last day (the 6th when it is the 8th), with the days left
export function rentReminderText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  items: MessageItem[],
  total: number,
  lastDay: string,
  today: string,
): string {
  const stage = STAGE_WORDS[language];
  return [
    ...opening(language, tenant, monthAndFlat(language, month, tenant.flatCode)),
    stage.rentReminderIntro,
    "",
    ...itemLines(language, items, month),
    DIVIDER,
    bold(`${stage.totalDue}: ${formatTaka(language, total)}`),
    "",
    rentLastDayLine(language, lastDay, today),
    ...closing(language),
  ].join("\n");
}

// A few days after the last day (the 11th when it is the 8th). Polite, but it asks to pay without more delay
// and to say if there is a problem.
export function rentOverdueText(
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  items: MessageItem[],
  total: number,
  lastDay: string,
): string {
  const stage = STAGE_WORDS[language];
  return [
    ...opening(language, tenant, monthAndFlat(language, month, tenant.flatCode)),
    stage.overdueIntro(formatDayMonth(language, lastDay)),
    "",
    ...itemLines(language, items, month),
    DIVIDER,
    bold(`${stage.totalDue}: ${formatTaka(language, total)}`),
    "",
    stage.overdueAsk,
    ...closing(language),
  ].join("\n");
}

// The electricity lines under the amount: the tenant's last day in bold and why to pay by then.
// On the last day itself the reminder says "today", and once it has passed only "please pay soon" is left.
// daysLeftLine is the countdown line, which only the reminder has.
function electricityDeadlineLines(
  language: ReceiptLanguage,
  tenantDeadline: string,
  today: string,
  daysLeftLine: (daysLeft: number) => string,
): string[] {
  const stage = STAGE_WORDS[language];
  const daysLeft = daysBetween(today, tenantDeadline);
  if (daysLeft < 0) return ["", WORDS[language].paySoon];
  const deadlineLine = bold(`${stage.deadline}: ${formatDayMonth(language, tenantDeadline)}`);
  return [deadlineLine, "", daysLeft === 0 ? stage.electricityToday : daysLeftLine(daysLeft)];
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
  const stage = STAGE_WORDS[language];
  return [
    ...opening(language, tenant, monthAndFlat(language, month, tenant.flatCode)),
    stage.electricityNewIntro,
    "",
    bold(`${stage.electricityBill}: ${formatTaka(language, amount)}`),
    ...electricityDeadlineLines(language, tenantDeadline, today, () => stage.payBeforeDeadline),
    ...closing(language),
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
  const stage = STAGE_WORDS[language];
  const item: MessageItem = { type: "ELECTRICITY", month, amount };
  return [
    ...opening(language, tenant, stage.electricityReminderIntro(tenant.flatCode)),
    // An empty message month, so the line always shows the bill's month: "বিদ্যুৎ বিল (নভেম্বর ২০২৬)"
    bold(`${itemLabel(language, item, "")}: ${formatTaka(language, amount)}`),
    ...electricityDeadlineLines(language, tenantDeadline, today, (daysLeft) =>
      stage.electricityDaysLeft(numberText(language, daysLeft), daysLeft),
    ),
    ...closing(language),
  ].join("\n");
}
