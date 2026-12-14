import { dateOnlyFromDate } from "../../lib/date-only";
import { thisMonthInDhaka } from "../../lib/dhaka-time";
import { monthOf, monthStart } from "../rent-charges/rent-charges.rules";
import {
  findAdvanceRefundsBetween,
  findAdvancesKeptBetween,
  findAdvancesReceivedBetween,
  findBillPaymentsBetween,
  findPaymentsBetween,
} from "./reports.repository";
import { addMonths, assertReportRange, buildIncomeReport, type MoneyOnDay, monthsFromTo } from "./reports.rules";
import type { IncomeReportQuery } from "./reports.validation";

// Money that came in, month by month. A year up to this month when no range is given.
export async function getIncomeReport(query: IncomeReportQuery) {
  const to = query.to ?? thisMonthInDhaka();
  const from = query.from ?? addMonths(to, -11);
  assertReportRange(from, to);

  const start = monthStart(from);
  const end = monthStart(addMonths(to, 1));
  const [payments, advances, refunds, keptAdvances, billPayments] = await Promise.all([
    findPaymentsBetween(start, end),
    findAdvancesReceivedBetween(start, end),
    findAdvanceRefundsBetween(start, end),
    findAdvancesKeptBetween(start, end),
    findBillPaymentsBetween(start, end),
  ]);

  const refundsOnDays: MoneyOnDay[] = refunds.flatMap((refund) =>
    refund.refundedOn && refund.refundAmount !== null ? [{ day: refund.refundedOn, amount: refund.refundAmount }] : [],
  );
  const keptOnDays: MoneyOnDay[] = keptAdvances.flatMap((advance) =>
    advance.settledOn && advance.keptAmount !== null ? [{ day: advance.settledOn, amount: advance.keptAmount }] : [],
  );

  const report = buildIncomeReport(monthsFromTo(from, to), {
    payments,
    advancesReceived: advances.map((advance) => ({ day: advance.receivedOn, amount: advance.amount })),
    refunds: refundsOnDays,
    kept: keptOnDays,
    billPayments,
  });
  return { from, to, ...report, keptAdvances: keptAdvances.map(formatKeptAdvance) };
}

type KeptAdvanceRow = Awaited<ReturnType<typeof findAdvancesKeptBetween>>[number];

// One line of the "advance kept" list: whose advance, how much we kept, and the note saying why
// The query only returns settled advances with a kept amount, so the fallbacks never happen.
function formatKeptAdvance(advance: KeptAdvanceRow) {
  const decidedOn = advance.settledOn ?? new Date(0);
  return {
    month: monthOf(decidedOn),
    decidedOn: dateOnlyFromDate(decidedOn),
    amount: advance.keptAmount ?? 0,
    status: advance.status,
    note: advance.settledNote,
    tenancy: { id: advance.tenancy.id, nameEn: advance.tenancy.nameEn, flatCode: advance.tenancy.flat.code },
  };
}
