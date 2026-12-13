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
