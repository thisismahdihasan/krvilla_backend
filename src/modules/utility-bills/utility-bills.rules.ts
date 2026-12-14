import type { MeterType } from "../../generated/prisma/enums";
import { BadRequestError, ConflictError } from "../../lib/app-error";
import { livedThereInMonth, nextMonth } from "../rent-charges/rent-charges.rules";

// Utility bill rules, kept free of the database so they are easy to test.
// Months are text like "2026-12".

export type BillStatus = "PAID" | "UNPAID";

// Wifi and waste bills are made by the Generate button from the tenant's fixed fees.
// Electricity is typed in by hand each month.
export type FixedFeeType = "WIFI" | "WASTE";

// Calculated every time it is read, never stored. A bill set to 0 taka (a wrong bill) has nothing to pay.
export function billStatus(amount: number, hasPayment: boolean): BillStatus {
  return hasPayment || amount === 0 ? "PAID" : "UNPAID";
}

// The one payment that counts. Voided ones stay in the history but do not count.
export function findCurrentPayment<Payment extends { voidedAt: Date | null }>(payments: Payment[]): Payment | null {
  return payments.find((payment) => payment.voidedAt === null) ?? null;
}

type TenancyForElectricity = {
  mainTenancyId: string | null;
  meterType: MeterType;
  moveInDate: Date;
  moveOutDate: Date | null;
};

// An electricity bill is entered for a main tenant with a postpaid meter who lived there that month.
// A tenant who has left can still get the bill of their last month, because the paper comes later.
export function assertCanEnterElectricity(tenancy: TenancyForElectricity, month: string, thisMonth: string) {
  if (tenancy.mainTenancyId !== null) {
    throw new BadRequestError("A sublet tenant pays the main tenant. Enter the bill for the flat's main tenant.");
  }
  if (tenancy.meterType !== "POSTPAID") {
    throw new BadRequestError("This tenant has a prepaid meter. Prepaid electricity is not tracked.");
  }
  if (month > thisMonth) {
    throw new BadRequestError(`The bill for ${month} cannot be entered before that month`);
  }
  if (!livedThereInMonth(tenancy, month)) {
    throw new BadRequestError(`This tenant did not live here in ${month}`);
  }
}

export type TenancyWithFixedFees = {
  id: string;
  moveInDate: Date;
  moveOutDate: Date | null;
  hasWifi: boolean;
  wifiFee: number | null;
  hasWaste: boolean;
  wasteFee: number | null;
};

export type NewFixedFeeBill = { tenancyId: string; type: FixedFeeType; amount: number };

// The key of a bill that already exists, like "tenancy-id:WIFI"
export function billKey(tenancyId: string, type: string): string {
  return `${tenancyId}:${type}`;
}

// The wifi and waste bills the Generate button makes for the month: one per service the tenant has,
// at the tenant's current fee. A bill that already exists is skipped, so pressing again never makes a double bill.
export function pickFixedFeeBills(
  tenancies: TenancyWithFixedFees[],
  month: string,
  existingBillKeys: Set<string>,
): NewFixedFeeBill[] {
  const bills: NewFixedFeeBill[] = [];
  for (const tenancy of tenancies) {
    if (!livedThereInMonth(tenancy, month)) continue;
    const services: { type: FixedFeeType; has: boolean; fee: number | null }[] = [
      { type: "WIFI", has: tenancy.hasWifi, fee: tenancy.wifiFee },
      { type: "WASTE", has: tenancy.hasWaste, fee: tenancy.wasteFee },
    ];
    for (const service of services) {
      if (service.has && service.fee !== null && !existingBillKeys.has(billKey(tenancy.id, service.type))) {
        bills.push({ tenancyId: tenancy.id, type: service.type, amount: service.fee });
      }
    }
  }
  return bills;
}

type BillState = { amount: number; isPaid: boolean };

// A bill is paid in full, once. A wrong "paid" mark is voided first, then the bill can be paid again.
export function assertCanPay(bill: BillState) {
  if (bill.isPaid) {
    throw new ConflictError("This bill is already paid. Void the wrong payment first if needed.");
  }
  if (bill.amount === 0) {
    throw new ConflictError("This bill is 0 taka, so there is nothing to pay");
  }
}

// The amount can only change while the bill is unpaid, so a paid amount never changes under a payment.
// 0 taka is allowed: that is how a bill entered by mistake is cancelled (bills are never deleted).
export function assertCanChangeAmount(bill: BillState, newAmount: number) {
  if (bill.isPaid) {
    throw new ConflictError("This bill is already paid. Void the payment first, then change the amount.");
  }
  if (bill.amount === newAmount) {
    throw new BadRequestError(`The amount is already ${newAmount} taka`);
  }
}

// The paper bill for a month comes the next month, with Palli Bidyut's last day a couple of weeks later.
// A last day outside the 3 months after the bill's month is surely a typing mistake.
// month is like "2026-11", lastDate like "2027-01-05".
export function assertPalliBidyutLastDate(month: string, lastDate: string) {
  const firstAllowed = `${nextMonth(month)}-01`;
  const firstTooLate = `${nextMonth(nextMonth(nextMonth(nextMonth(month))))}-01`;
  if (lastDate < firstAllowed || lastDate >= firstTooLate) {
    throw new BadRequestError(
      `Palli Bidyut's last date ${lastDate} does not fit a bill for ${month}. It must be in the 3 months after it.`,
    );
  }
}

// Only an electricity bill comes from Palli Bidyut
export function assertIsElectricity(type: string) {
  if (type !== "ELECTRICITY") {
    throw new BadRequestError("Only an electricity bill has a Palli Bidyut last date");
  }
}
