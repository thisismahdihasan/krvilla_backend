import { BadRequestError, ConflictError } from "../../lib/app-error";
import { dateFromDateOnly, dateOnlyFromDate } from "../../lib/date-only";

// Rent rules, kept free of the database so they are easy to test.
// Months are text like "2026-12" and days are text like "2026-12-13".

// Rent is due by the last day to pay, which the super admin sets (8 at first). Each month's charges keep
// the last day they were made with, in dueDate. The day after it, an unpaid month shows as overdue.

export type RentStatus = "PAID" | "PARTIAL" | "UNPAID" | "OVERDUE";

// The first day of the month, which is what RentCharge.month stores
export function monthStart(month: string): Date {
  return dateFromDateOnly(`${month}-01`);
}

// The month's last day to pay as a date: month "2026-12" and day 8 give 2026-12-08
export function dueDateOf(month: string, lastDay: number): Date {
  return dateFromDateOnly(`${month}-${String(lastDay).padStart(2, "0")}`);
}

// A stored date back to month text: 2026-12-01 becomes "2026-12"
export function monthOf(date: Date): string {
  return dateOnlyFromDate(date).slice(0, 7);
}

export function nextMonth(month: string): string {
  const [year = 0, monthNumber = 0] = month.split("-").map(Number);
  return monthNumber === 12 ? `${year + 1}-01` : `${year}-${String(monthNumber + 1).padStart(2, "0")}`;
}

// Charges can be made for this month or next month, never further ahead. This stops typing mistakes like 2062.
export function assertMonthNotTooFarAhead(month: string, thisMonth: string) {
  if (month > nextMonth(thisMonth)) {
    throw new BadRequestError(`Rent can be created up to ${nextMonth(thisMonth)}, not for ${month}`);
  }
}

// Voided payments do not count
export function sumPaid(payments: { amount: number; voidedAt: Date | null }[]): number {
  return payments.filter((payment) => payment.voidedAt === null).reduce((total, payment) => total + payment.amount, 0);
}

// Calculated every time it is read, never stored
export function rentStatus(charge: { amountDue: number; paidTotal: number; dueDay: string }, today: string): RentStatus {
  if (charge.paidTotal >= charge.amountDue) return "PAID";
  if (today > charge.dueDay) return "OVERDUE";
  if (charge.paidTotal > 0) return "PARTIAL";
  return "UNPAID";
}

// Paying more than what is left is not allowed
export function assertPaymentFits(charge: { amountDue: number; paidTotal: number }, amount: number) {
  const remaining = charge.amountDue - charge.paidTotal;
  if (remaining <= 0) {
    throw new ConflictError("This month is already fully paid");
  }
  if (amount > remaining) {
    throw new ConflictError(`Only ${remaining} taka is left for this month, so ${amount} taka cannot be taken`);
  }
}

// The month's amount cannot go below what the tenant has already paid
export function assertNewAmountCoversPaid(newAmount: number, paidTotal: number) {
  if (newAmount < paidTotal) {
    throw new ConflictError(
      `The tenant already paid ${paidTotal} taka for this month, so the amount cannot be less than that. ` +
        "Void a wrong payment first if needed.",
    );
  }
}

export type TenancyForCharge = {
  id: string;
  rentAmount: number;
  moveInDate: Date;
  moveOutDate: Date | null;
};

// Who gets a charge for the month: tenants who had moved in by then and had not moved out
// before it started, and who do not have a charge for that month yet.
// A tenant who moves in or out in the middle of the month gets the full rent;
// the admin changes the amount with a reason when needed.
export function pickTenanciesToCharge(
  tenancies: TenancyForCharge[],
  month: string,
  alreadyChargedTenancyIds: Set<string>,
): TenancyForCharge[] {
  return tenancies.filter(
    (tenancy) => livedThereInMonth(tenancy, month) && !alreadyChargedTenancyIds.has(tenancy.id),
  );
}

// True when the tenant had moved in by that month and had not moved out before it started.
// Rent and utility bills both use this.
export function livedThereInMonth(tenancy: { moveInDate: Date; moveOutDate: Date | null }, month: string): boolean {
  const movedInByThen = monthOf(tenancy.moveInDate) <= month;
  const leftBefore = tenancy.moveOutDate !== null && monthOf(tenancy.moveOutDate) < month;
  return movedInByThen && !leftBefore;
}
