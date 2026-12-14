import type { UtilityType } from "../../generated/prisma/enums";
import { sumPaid } from "../rent-charges/rent-charges.rules";
import { billStatus, findCurrentPayment } from "../utility-bills/utility-bills.rules";

// Which amounts go into a tenant message, kept free of the database so they are easy to test.
// A message only asks for money that is still unpaid. Paid items are left out.

export type MessageItemType = "RENT" | "WASTE" | "WIFI" | "ELECTRICITY";

// month is the month the item belongs to, like "2026-12". Electricity bills can be from earlier months,
// so each one is shown with its own month.
export type MessageItem = { type: MessageItemType; month: string; amount: number };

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

export type ElectricityBillForMessage = BillForMessage & { month: string };

// The monthly message: rent, waste and wifi of the month together, in this order, because tenants tend to skip
// the waste bill when it is asked for on its own.
// Palli Bidyut's paper bill always comes the month after (December's bill arrives around 15-20 January and is
// entered as December), so electricity is never looked up by the message's month. When asked for, every
// electricity bill of the tenant that is still unpaid is added, oldest first, each with its own month.
export function monthlyItems(
  month: string,
  charge: ChargeForMessage | null,
  monthBills: BillForMessage[],
  electricityBills: ElectricityBillForMessage[],
  withElectricity: boolean,
): { items: MessageItem[]; electricityAvailable: boolean } {
  const billOf = (type: UtilityType) => monthBills.find((bill) => bill.type === type);

  const monthItems: MessageItem[] = [
    { type: "RENT", month, amount: unpaidRent(charge) },
    { type: "WASTE", month, amount: unpaidBill(billOf("WASTE")) },
    { type: "WIFI", month, amount: unpaidBill(billOf("WIFI")) },
  ];
  const electricityItems: MessageItem[] = electricityBills
    .map((bill) => ({ type: "ELECTRICITY" as const, month: bill.month, amount: unpaidBill(bill) }))
    .filter((item) => item.amount > 0)
    .sort((first, second) => first.month.localeCompare(second.month));

  const items = withElectricity ? [...monthItems, ...electricityItems] : monthItems;
  return {
    items: items.filter((item) => item.amount > 0),
    electricityAvailable: electricityItems.length > 0,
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
