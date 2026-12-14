// The house is in Bangladesh, so "today" and "this month" always mean the Asia/Dhaka calendar,
// even when the server runs in another time zone.

const dhakaDayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Dhaka",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// Today's date in Dhaka as text like "2026-12-13" (en-CA writes dates this way)
export function todayInDhaka(now: Date = new Date()): string {
  return dhakaDayFormat.format(now);
}

// This month in Dhaka as text like "2026-12"
export function thisMonthInDhaka(now: Date = new Date()): string {
  return todayInDhaka(now).slice(0, 7);
}

const dhakaHourFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", hourCycle: "h23" });

// The hour on the clock in Dhaka right now, 0 to 23
export function hourInDhaka(now: Date = new Date()): number {
  return Number(dhakaHourFormat.format(now));
}

// The moment a Dhaka clock shows hour:00 on that day. Bangladesh is always UTC+6 (no summer time).
// day is text like "2026-12-14".
export function dhakaMoment(day: string, hour: number): Date {
  return new Date(`${day}T${String(hour).padStart(2, "0")}:00:00+06:00`);
}

const dhakaDateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Dhaka",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

// The date and time on a Dhaka clock, as text like "14 Dec 2026, 11:45 pm"
export function dhakaDateTimeText(now: Date = new Date()): string {
  return dhakaDateTimeFormat.format(now);
}
