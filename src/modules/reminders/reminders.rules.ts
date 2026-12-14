import { BadRequestError } from "../../lib/app-error";
import { addDays } from "../../lib/date-only";
import { dhakaMoment } from "../../lib/dhaka-time";

// The reminder settings and the rules built on them, kept free of the database so they are easy to test.
// Days are text like "2026-12-14", months like "2026-12".

// A "remind me later" button under the daily Telegram message:
// AFTER_HOURS: "১ ঘণ্টা পর". AT_HOUR: "বিকাল ৪টায়" (today, or tomorrow if that hour has passed).
export type SnoozeOption = { kind: "AFTER_HOURS"; hours: number } | { kind: "AT_HOUR"; hour: number };

export type ReminderSettings = {
  // The hour (0-23, Dhaka time) the daily message is sent
  digestHour: number;
  snoozeOptions: SnoozeOption[];
  // Rent: the bill goes on the 1st and has to be paid by rentLastDay (only the super admin changes it).
  // The other days are counted from the last day: the reminder before it, the "time has passed"
  // message and the phone call after it.
  rentLastDay: number;
  rentReminderDaysBefore: number;
  rentOverdueDaysAfter: number;
  rentPhoneDaysAfter: number;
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

// The last day to pay can be from the 3rd to the 20th, and every rent day must fall by the 28th,
// because February has no 29th in most years
export const RENT_LAST_DAY_MIN = 3;
export const RENT_LAST_DAY_MAX = 20;
const LATEST_DAY = 28;

// The order of the rent days must make sense: the "time has passed" message after the last day,
// and the phone call after that, still inside the month
export function assertValidSettings(settings: ReminderSettings) {
  const { rentLastDay, rentOverdueDaysAfter, rentPhoneDaysAfter } = settings;
  const problems: string[] = [];
  if (rentLastDay < RENT_LAST_DAY_MIN || rentLastDay > RENT_LAST_DAY_MAX) {
    problems.push(`rentLastDay must be from ${RENT_LAST_DAY_MIN} to ${RENT_LAST_DAY_MAX}`);
  }
  if (rentPhoneDaysAfter <= rentOverdueDaysAfter) {
    problems.push("rentPhoneDaysAfter must be more than rentOverdueDaysAfter");
  }
  if (rentLastDay + rentPhoneDaysAfter > LATEST_DAY) {
    problems.push(`The phone day (rentLastDay + rentPhoneDaysAfter) must be on or before the ${LATEST_DAY}th`);
  }
  if (problems.length > 0) {
    throw new BadRequestError(problems.join(". "));
  }
}

// The rent days of one month, counted from that month's last day to pay (8 gives 6, 11 and 13).
// reminderDay is null when it would fall on the 1st or before: the bill on the 1st already says the last day.
export type RentDays = { lastDay: number; reminderDay: number | null; overdueDay: number; phoneDay: number };

export function rentDaysOf(lastDay: number, settings: ReminderSettings): RentDays {
  const reminderDay = lastDay - settings.rentReminderDaysBefore;
  return {
    lastDay,
    reminderDay: reminderDay > 1 ? reminderDay : null,
    overdueDay: Math.min(lastDay + settings.rentOverdueDaysAfter, LATEST_DAY),
    phoneDay: Math.min(lastDay + settings.rentPhoneDaysAfter, LATEST_DAY),
  };
}

// The tenant's last day to pay an electricity bill: a few days before Palli Bidyut's own last date,
// so the money is in hand before the late fee starts
export function tenantDeadlineOf(palliBidyutLastDate: string, daysBefore: number): string {
  return addDays(palliBidyutLastDate, -daysBefore);
}

export type RentStage = "RENT_FIRST" | "RENT_REMINDER" | "RENT_OVERDUE";

// Which rent message is due on this day of the month, if any. Each one stays on offer until the next one
// starts, so a missed day is not lost. Between the last day and the overdue day nothing new is offered:
// the reminder counts down to the last day, and the "time has passed" message has its own day.
export function rentStageOn(dayOfMonth: number, days: RentDays): RentStage | null {
  const { lastDay, reminderDay, overdueDay, phoneDay } = days;
  if (reminderDay !== null && dayOfMonth >= reminderDay && dayOfMonth <= lastDay) return "RENT_REMINDER";
  if (dayOfMonth <= lastDay) return "RENT_FIRST";
  if (dayOfMonth >= overdueDay && dayOfMonth < phoneDay) return "RENT_OVERDUE";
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
