import { BadRequestError } from "../../lib/app-error";
import { addDays } from "../../lib/date-only";
import { dhakaMoment } from "../../lib/dhaka-time";
import { RENT_DUE_DAY } from "../rent-charges/rent-charges.rules";

// The reminder settings and the rules built on them, kept free of the database so they are easy to test.
// Days are text like "2026-12-14", months like "2026-12".

// A "remind me later" button under the daily Telegram message:
// AFTER_HOURS: "১ ঘণ্টা পর". AT_HOUR: "বিকাল ৪টায়" (today, or tomorrow if that hour has passed).
export type SnoozeOption = { kind: "AFTER_HOURS"; hours: number } | { kind: "AT_HOUR"; hour: number };

export type ReminderSettings = {
  // The hour (0-23, Dhaka time) the daily message is sent
  digestHour: number;
  snoozeOptions: SnoozeOption[];
  // The days of the month for the rent messages to tenants, and the day the bot says to phone instead
  rentFirstDay: number;
  rentReminderDay: number;
  rentOverdueDay: number;
  rentPhoneDay: number;
  // Electricity: the tenant's last day is this many days before Palli Bidyut's last date,
  // and the reminder goes this many days before the tenant's last day
  electricityTenantDaysBefore: number;
  electricityReminderDaysBefore: number;
};

export const DEFAULT_SNOOZE_OPTIONS: SnoozeOption[] = [
  { kind: "AFTER_HOURS", hours: 1 },
  { kind: "AT_HOUR", hour: 16 },
];

export const MAX_SNOOZE_OPTIONS = 3;

// The order of the rent days must make sense: the first message and the reminder come before the last day
// to pay (the 10th), the "time has passed" message after it, and the phone call last.
export function assertValidSettings(settings: ReminderSettings) {
  const { rentFirstDay, rentReminderDay, rentOverdueDay, rentPhoneDay } = settings;
  const problems: string[] = [];
  if (!(rentFirstDay >= 1 && rentFirstDay < rentReminderDay)) {
    problems.push("rentFirstDay must be at least 1 and before rentReminderDay");
  }
  if (rentReminderDay > RENT_DUE_DAY) {
    problems.push(`rentReminderDay must be on or before the ${RENT_DUE_DAY}th, the last day to pay`);
  }
  if (rentOverdueDay <= RENT_DUE_DAY) {
    problems.push(`rentOverdueDay must be after the ${RENT_DUE_DAY}th, the last day to pay`);
  }
  if (!(rentPhoneDay > rentOverdueDay && rentPhoneDay <= 28)) {
    problems.push("rentPhoneDay must be after rentOverdueDay and at most 28");
  }
  if (problems.length > 0) {
    throw new BadRequestError(problems.join(". "));
  }
}

// The tenant's last day to pay an electricity bill: a few days before Palli Bidyut's own last date,
// so the money is in hand before the late fee starts
export function tenantDeadlineOf(palliBidyutLastDate: string, daysBefore: number): string {
  return addDays(palliBidyutLastDate, -daysBefore);
}

export type RentStage = "RENT_FIRST" | "RENT_REMINDER" | "RENT_OVERDUE";

// Which rent message is due on this day of the month, if any. Each one stays on offer until the next one
// starts, so a missed day is not lost. Between the 10th and the overdue day nothing new is offered:
// the reminder counts down to the 10th, and the "time has passed" message has its own day.
export function rentStageOn(dayOfMonth: number, settings: ReminderSettings): RentStage | null {
  if (dayOfMonth >= settings.rentFirstDay && dayOfMonth < settings.rentReminderDay) return "RENT_FIRST";
  if (dayOfMonth >= settings.rentReminderDay && dayOfMonth <= RENT_DUE_DAY) return "RENT_REMINDER";
  if (dayOfMonth >= settings.rentOverdueDay && dayOfMonth < settings.rentPhoneDay) return "RENT_OVERDUE";
  return null;
}

export type ElectricityStage = "ELECTRICITY_NEW" | "ELECTRICITY_REMINDER" | "PHONE";

// What to do about one unpaid electricity bill today.
// sentNewOn: the day its first message was marked as sent, if it was. reminderSent: the reminder was marked too.
// A bill entered without Palli Bidyut's last date only gets its first message.
export function electricityStageOn(
  today: string,
  bill: { tenantDeadline: string | null; sentNewOn: string | null; reminderSent: boolean },
  reminderDaysBefore: number,
): ElectricityStage | null {
  if (bill.tenantDeadline === null) {
    return bill.sentNewOn === null ? "ELECTRICITY_NEW" : null;
  }
  if (today > bill.tenantDeadline) return "PHONE";
  if (bill.sentNewOn === null) return "ELECTRICITY_NEW";

  const reminderDay = addDays(bill.tenantDeadline, -reminderDaysBefore);
  // A first message sent on or after the reminder day already said the last day, so no second one
  const reminderStillUseful = bill.sentNewOn < reminderDay;
  if (today >= reminderDay && reminderStillUseful && !bill.reminderSent) return "ELECTRICITY_REMINDER";
  return null;
}

// The Bangla words on a snooze button: "১ ঘণ্টা পর", "বিকাল ৪টায়"
export function snoozeLabel(option: SnoozeOption): string {
  if (option.kind === "AFTER_HOURS") {
    return `${banglaNumber(option.hours)} ঘণ্টা পর`;
  }
  return `${hourLabel(option.hour)}টায়`;
}

// "সকাল ৯", "দুপুর ১২", "বিকাল ৪", "সন্ধ্যা ৬", "রাত ১০"
export function hourLabel(hour: number): string {
  const twelveHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${partOfDay(hour)} ${banglaNumber(twelveHour)}`;
}

function partOfDay(hour: number): string {
  if (hour >= 4 && hour < 12) return "সকাল";
  if (hour >= 12 && hour < 15) return "দুপুর";
  if (hour >= 15 && hour < 18) return "বিকাল";
  if (hour >= 18 && hour < 20) return "সন্ধ্যা";
  return "রাত";
}

export function banglaNumber(value: number): string {
  return new Intl.NumberFormat("bn-BD").format(value);
}

// When a snoozed daily message comes back. today and hourNow are in Dhaka time.
export function snoozeUntil(option: SnoozeOption, now: Date, today: string, hourNow: number): Date {
  if (option.kind === "AFTER_HOURS") {
    return new Date(now.getTime() + option.hours * 60 * 60 * 1000);
  }
  const day = option.hour > hourNow ? today : addDays(today, 1);
  return dhakaMoment(day, option.hour);
}
