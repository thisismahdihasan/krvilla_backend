import { BadRequestError } from "./app-error";

// Postgres DATE columns hold a day only: no time and no time zone.
// The API sends and receives such days as text like "2026-12-01".

export function dateFromDateOnly(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function dateOnlyFromDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// Days are text like "2026-12-13", so comparing the text compares the days.
// what names the day in the error, for example "The refund day".
export function assertNotAfterToday(what: string, day: string, today: string) {
  if (day > today) {
    throw new BadRequestError(`${what} ${day} is in the future`);
  }
}

// Moves a day forward (or back with a negative count): addDays("2026-12-30", 3) is "2027-01-02"
export function addDays(day: string, count: number): string {
  const date = dateFromDateOnly(day);
  date.setUTCDate(date.getUTCDate() + count);
  return dateOnlyFromDate(date);
}

// Whole days from the first day to the second (negative when the second is earlier)
export function daysBetween(from: string, to: string): number {
  const oneDay = 24 * 60 * 60 * 1000;
  return Math.round((dateFromDateOnly(to).getTime() - dateFromDateOnly(from).getTime()) / oneDay);
}

// The day of the month: 14 for "2026-12-14"
export function dayOfMonth(day: string): number {
  return Number(day.slice(8, 10));
}
