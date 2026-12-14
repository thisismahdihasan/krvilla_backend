import type { PaymentSource, UtilityType } from "../../generated/prisma/enums";
import { BadRequestError } from "../../lib/app-error";
import { monthOf } from "../rent-charges/rent-charges.rules";

// The income report, kept free of the database so it is easy to test. Months are text like "2026-12".

export const MAX_REPORT_MONTHS = 24;

export type PaymentForReport = { paidOn: Date; amount: number; source: PaymentSource };
export type MoneyOnDay = { day: Date; amount: number };
export type BillPaymentForReport = PaymentForReport & { type: UtilityType };

export type BillsCollected = {
  electricity: number;
  wifi: number;
  waste: number;
  total: number;
  paidBy: { cash: number; bkash: number; nagad: number };
};

export type IncomeAmounts = {
  rent: { cash: number; bkash: number; nagad: number; total: number };
  advanceReceived: number;
  totalReceived: number;
  advanceAdjusted: number;
  advanceRefunded: number;
  netReceived: number;
  advanceKept: number;
  billsCollected: BillsCollected;
};

export type IncomeMonth = IncomeAmounts & { month: string };

// addMonths("2026-12", 1) is "2027-01", addMonths("2026-12", -11) is "2026-01"
export function addMonths(month: string, count: number): string {
  const [year = 0, monthNumber = 0] = month.split("-").map(Number);
  const index = year * 12 + (monthNumber - 1) + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

// Every month from the first to the last, oldest first
export function monthsFromTo(from: string, to: string): string[] {
  const months: string[] = [];
  for (let month = from; month <= to; month = addMonths(month, 1)) {
    months.push(month);
  }
  return months;
}

export function assertReportRange(from: string, to: string) {
  if (from > to) {
    throw new BadRequestError(`The first month ${from} is after the last month ${to}`);
  }
  if (monthsFromTo(from, to).length > MAX_REPORT_MONTHS) {
    throw new BadRequestError(`A report can cover at most ${MAX_REPORT_MONTHS} months`);
  }
}

// Money is counted in the month of its day: a payment by its payment day, an advance by the day it came,
// a refund by the day it was given back. Rent paid from an advance is shown on its own and is not new money,
// because the advance was already counted when it came.
// Advance money we keep (forfeited, or not given back) is counted in the month it was decided, on its own line.
// It is not new money either, because the advance was counted when it came, but it shows what stays with us.
// Utility bills collected are shown on their own line too, by the day they were paid. They are not added to
// totalReceived, because that money is passed on to Palli Bidyut, the wifi provider and the waste collector.
// The payments passed in must not include voided ones.
export function buildIncomeReport(
  months: string[],
  money: {
    payments: PaymentForReport[];
    advancesReceived: MoneyOnDay[];
    refunds: MoneyOnDay[];
    kept: MoneyOnDay[];
    billPayments: BillPaymentForReport[];
  },
) {
  const rows = new Map(months.map((month) => [month, emptyAmounts()]));
  const rowOf = (day: Date) => rows.get(monthOf(day));

  for (const payment of money.payments) {
    const row = rowOf(payment.paidOn);
    if (!row) continue;
    if (payment.source === "CASH") row.rent.cash += payment.amount;
    if (payment.source === "BKASH") row.rent.bkash += payment.amount;
    if (payment.source === "NAGAD") row.rent.nagad += payment.amount;
    if (payment.source === "ADVANCE_ADJUSTMENT") row.advanceAdjusted += payment.amount;
  }
  for (const advance of money.advancesReceived) {
    const row = rowOf(advance.day);
    if (row) row.advanceReceived += advance.amount;
  }
  for (const refund of money.refunds) {
    const row = rowOf(refund.day);
    if (row) row.advanceRefunded += refund.amount;
  }
  for (const kept of money.kept) {
    const row = rowOf(kept.day);
    if (row) row.advanceKept += kept.amount;
  }
  for (const bill of money.billPayments) {
    const row = rowOf(bill.paidOn);
    if (row) addBillPayment(row.billsCollected, bill);
  }

  const monthRows: IncomeMonth[] = months.map((month) => ({ month, ...withTotals(rows.get(month) ?? emptyAmounts()) }));
  const totals = addUp(monthRows);
  // Newest month first, like the rent list
  return { months: [...monthRows].reverse(), totals };
}

function addBillPayment(bills: BillsCollected, payment: BillPaymentForReport) {
  if (payment.type === "ELECTRICITY") bills.electricity += payment.amount;
  if (payment.type === "WIFI") bills.wifi += payment.amount;
  if (payment.type === "WASTE") bills.waste += payment.amount;
  if (payment.source === "CASH") bills.paidBy.cash += payment.amount;
  if (payment.source === "BKASH") bills.paidBy.bkash += payment.amount;
  if (payment.source === "NAGAD") bills.paidBy.nagad += payment.amount;
}

function emptyAmounts(): IncomeAmounts {
  return {
    rent: { cash: 0, bkash: 0, nagad: 0, total: 0 },
    advanceReceived: 0,
    totalReceived: 0,
    advanceAdjusted: 0,
    advanceRefunded: 0,
    netReceived: 0,
    advanceKept: 0,
    billsCollected: { electricity: 0, wifi: 0, waste: 0, total: 0, paidBy: { cash: 0, bkash: 0, nagad: 0 } },
  };
}

// Fills in the totals from the other numbers
function withTotals(amounts: IncomeAmounts): IncomeAmounts {
  const rentTotal = amounts.rent.cash + amounts.rent.bkash + amounts.rent.nagad;
  const totalReceived = rentTotal + amounts.advanceReceived;
  const bills = amounts.billsCollected;
  return {
    ...amounts,
    rent: { ...amounts.rent, total: rentTotal },
    totalReceived,
    netReceived: totalReceived - amounts.advanceRefunded,
    billsCollected: { ...bills, total: bills.electricity + bills.wifi + bills.waste },
  };
}

function addUp(rows: IncomeAmounts[]): IncomeAmounts {
  const sum = emptyAmounts();
  for (const row of rows) {
    sum.rent.cash += row.rent.cash;
    sum.rent.bkash += row.rent.bkash;
    sum.rent.nagad += row.rent.nagad;
    sum.advanceReceived += row.advanceReceived;
    sum.advanceAdjusted += row.advanceAdjusted;
    sum.advanceRefunded += row.advanceRefunded;
    sum.advanceKept += row.advanceKept;
    sum.billsCollected.electricity += row.billsCollected.electricity;
    sum.billsCollected.wifi += row.billsCollected.wifi;
    sum.billsCollected.waste += row.billsCollected.waste;
    sum.billsCollected.paidBy.cash += row.billsCollected.paidBy.cash;
    sum.billsCollected.paidBy.bkash += row.billsCollected.paidBy.bkash;
    sum.billsCollected.paidBy.nagad += row.billsCollected.paidBy.nagad;
  }
  return withTotals(sum);
}
