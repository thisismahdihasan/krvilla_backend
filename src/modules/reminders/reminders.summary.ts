import { formatMonth, formatTaka } from "../receipts/receipt-text";
import { unpaidBill, unpaidRent } from "../tenant-messages/tenant-messages.rules";
import type { DigestBill, DigestCharge, DigestTenant } from "./reminders.digest";
import { banglaNumber } from "./reminders.rules";
import { escapeHtml } from "./reminders.digest-text";

// The message on the 1st (or the first check after it): how much of last month's money came in.
// It counts what belongs to the month (its rent, waste and wifi), not the cash that came in that month.
// The income report in /reports is the one for cash. Electricity is left out: on the 1st the month's paper bill
// has not come yet (it comes around the 15th-20th), and the daily message follows it from then.

export type MonthSummary = {
  month: string;
  rent: { due: number; collected: number };
  bills: { due: number; collected: number };
  // Who still owes something for the month, most first
  owing: { tenant: DigestTenant; amount: number }[];
};

export function buildMonthSummary(
  month: string,
  tenants: DigestTenant[],
  charges: DigestCharge[],
  bills: DigestBill[],
): MonthSummary | null {
  const monthCharges = charges.filter((charge) => charge.month === month);
  if (monthCharges.length === 0) return null;
  const monthBills = bills.filter((bill) => bill.month === month && bill.type !== "ELECTRICITY");

  const rentDue = monthCharges.reduce((total, charge) => total + charge.amountDue, 0);
  const rentLeft = monthCharges.reduce((total, charge) => total + unpaidRent(charge), 0);
  const billsDue = monthBills.reduce((total, bill) => total + bill.amount, 0);
  const billsLeft = monthBills.reduce((total, bill) => total + unpaidBill(bill), 0);

  const owing = tenants
    .map((tenant) => ({
      tenant,
      amount:
        monthCharges.filter((charge) => charge.tenancyId === tenant.id).reduce((total, c) => total + unpaidRent(c), 0) +
        monthBills.filter((bill) => bill.tenancyId === tenant.id).reduce((total, b) => total + unpaidBill(b), 0),
    }))
    .filter((row) => row.amount > 0)
    .sort((first, second) => second.amount - first.amount);

  return {
    month,
    rent: { due: rentDue, collected: rentDue - rentLeft },
    bills: { due: billsDue, collected: billsDue - billsLeft },
    owing,
  };
}

// B29: the month's totals, then who still owes, most first
export function monthSummaryText(summary: MonthSummary): string {
  const taka = (amount: number) => formatTaka("BN", amount);
  const lines = [
    "<b>📊 কে.আর ভিলা | মাসের হিসাব</b>",
    formatMonth("BN", summary.month),
    "",
    "<b>বাসা ভাড়া</b>",
    `মোট পাওনা: ${taka(summary.rent.due)}`,
    `আদায় হয়েছে: ${taka(summary.rent.collected)}`,
    "",
    "<b>ময়লা ও ওয়াইফাই বিল</b>",
    `মোট পাওনা: ${taka(summary.bills.due)}`,
    `আদায় হয়েছে: ${taka(summary.bills.collected)}`,
    "",
  ];
  if (summary.owing.length === 0) {
    lines.push("সবার ভাড়া ও মাসিক বিল আদায় হয়েছে। কোনো বকেয়া নেই। ✅");
  } else {
    lines.push(`<b>💰 এখনো বাকি (${banglaNumber(summary.owing.length)} জন)</b>`);
    lines.push(...summary.owing.map((row) => `• ${row.tenant.flatCode} — ${escapeHtml(row.tenant.name)}: ${taka(row.amount)}`));
  }
  return lines.join("\n");
}
