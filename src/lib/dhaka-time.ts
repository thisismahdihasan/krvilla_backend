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
