import { thisMonthInDhaka } from "../../lib/dhaka-time";
import { monthStart } from "../rent-charges/rent-charges.rules";
import { findAdvanceRefundsBetween, findAdvancesReceivedBetween, findPaymentsBetween } from "./reports.repository";
import { addMonths, assertReportRange, buildIncomeReport, type MoneyOnDay, monthsFromTo } from "./reports.rules";
import type { IncomeReportQuery } from "./reports.validation";

// Money that came in, month by month. A year up to this month when no range is given.
export async function getIncomeReport(query: IncomeReportQuery) {
  const to = query.to ?? thisMonthInDhaka();
  const from = query.from ?? addMonths(to, -11);
  assertReportRange(from, to);

  const start = monthStart(from);
  const end = monthStart(addMonths(to, 1));
  const [payments, advances, refunds] = await Promise.all([
    findPaymentsBetween(start, end),
    findAdvancesReceivedBetween(start, end),
    findAdvanceRefundsBetween(start, end),
  ]);

  const refundsOnDays: MoneyOnDay[] = refunds.flatMap((refund) =>
    refund.refundedOn && refund.refundAmount !== null ? [{ day: refund.refundedOn, amount: refund.refundAmount }] : [],
  );
  const report = buildIncomeReport(monthsFromTo(from, to), {
    payments,
    advancesReceived: advances.map((advance) => ({ day: advance.receivedOn, amount: advance.amount })),
    refunds: refundsOnDays,
  });
  return { from, to, ...report };
}
