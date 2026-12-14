import type { UtilityType } from "../../generated/prisma/enums";
import { sumPaid } from "../rent-charges/rent-charges.rules";
import { billStatus, findCurrentPayment } from "../utility-bills/utility-bills.rules";

// Which amounts go into a tenant message, kept free of the database so they are easy to test.
// A message only asks for money that is still unpaid. Paid items are left out.

export type MessageItemType = "RENT" | "WASTE" | "WIFI" | "ELECTRICITY";

export type MessageItem = { type: MessageItemType; amount: number };

export type ChargeForMessage = {
  amountDue: number;
  payments: { amount: number; voidedAt: Date | null }[];
};

export type BillForMessage = {
  type: UtilityType;
  amount: number;
  payments: { voidedAt: Date | null }[];
};

// What is left of the month's rent. Nothing when there is no charge for the month.
export function unpaidRent(charge: ChargeForMessage | null): number {
  if (!charge) return 0;
  return Math.max(0, charge.amountDue - sumPaid(charge.payments));
}

// A bill is paid in full or not at all, so it is either its whole amount or nothing.
// A bill set to 0 taka (cancelled) counts as paid.
export function unpaidBill(bill: BillForMessage | undefined): number {
  if (!bill) return 0;
  const isPaid = findCurrentPayment(bill.payments) !== null;
  return billStatus(bill.amount, isPaid) === "UNPAID" ? bill.amount : 0;
}

// The monthly message: rent, waste and wifi together, in this order, because tenants tend to skip the waste bill
// when it is asked for on its own. Electricity comes later in the month (the paper bill arrives after the 15th),
// so it is added only when asked for and when that month's bill is already entered and unpaid.
export function monthlyItems(
  charge: ChargeForMessage | null,
  bills: BillForMessage[],
  withElectricity: boolean,
): { items: MessageItem[]; electricityAvailable: boolean } {
  const billOf = (type: UtilityType) => bills.find((bill) => bill.type === type);
  const electricity = unpaidBill(billOf("ELECTRICITY"));

  const candidates: MessageItem[] = [
    { type: "RENT", amount: unpaidRent(charge) },
    { type: "WASTE", amount: unpaidBill(billOf("WASTE")) },
    { type: "WIFI", amount: unpaidBill(billOf("WIFI")) },
    { type: "ELECTRICITY", amount: withElectricity ? electricity : 0 },
  ];

  return {
    items: candidates.filter((item) => item.amount > 0),
    electricityAvailable: electricity > 0,
  };
}

export function totalOf(items: MessageItem[]): number {
  return items.reduce((total, item) => total + item.amount, 0);
}

// The "please pay by" day is the rent's due day, but only when the message asks for rent and that day has not passed.
// Days are text like "2026-12-10", so comparing the text compares the days.
export function payByDay(items: MessageItem[], dueDay: string, today: string): string | null {
  const asksForRent = items.some((item) => item.type === "RENT");
  return asksForRent && today <= dueDay ? dueDay : null;
}
