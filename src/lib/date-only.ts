// Postgres DATE columns hold a day only: no time and no time zone.
// The API sends and receives such days as text like "2026-12-01".

export function dateFromDateOnly(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function dateOnlyFromDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
