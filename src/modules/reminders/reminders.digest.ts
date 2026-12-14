import type { MeterType, TenantMessageKind, UtilityType } from "../../generated/prisma/enums";
import { dateOnlyFromDate, daysBetween, dayOfMonth } from "../../lib/date-only";
import { addMonths } from "../reports/reports.rules";
import { livedThereInMonth } from "../rent-charges/rent-charges.rules";
import { unpaidBill, unpaidRent } from "../tenant-messages/tenant-messages.rules";
import type { MessageTarget } from "../telegram/telegram.codes";
import { electricityStageOn, type ReminderSettings, rentDaysOf, rentStageOn, tenantDeadlineOf } from "./reminders.rules";

// What the daily Telegram message is about, worked out from plain data so it is easy to test.
// The words are in reminders.digest-text.ts. Days are text like "2026-12-14", months like "2026-12".

export type DigestTenant = {
  id: string;
  name: string;
  phone: string;
  flatCode: string;
  status: "ACTIVE" | "LEFT";
  meterType: MeterType;
  moveInDate: Date;
  moveOutDate: Date | null;
  toLetPosted: boolean;
  electricityBillId: string | null;
};

export type DigestCharge = {
  tenancyId: string;
  month: string;
  // The month's last day to pay, as its bill told the tenant, like "2026-12-08"
  lastDay: string;
  amountDue: number;
  payments: { amount: number; voidedAt: Date | null }[];
};

export type DigestBill = {
  id: string;
  tenancyId: string;
  type: UtilityType;
  month: string;
  amount: number;
  payments: { voidedAt: Date | null }[];
  palliBidyutLastDate: string | null;
  paidToPalliBidyutOn: string | null;
};

export type DigestSend = { tenancyId: string; kind: TenantMessageKind; month: string; sentOn: string };

export type DigestData = {
  // Main tenants only (a sublet tenant pays the main tenant): everyone living here, and those who left lately
  tenants: DigestTenant[];
  charges: DigestCharge[];
  bills: DigestBill[];
  sends: DigestSend[];
  hasChargesThisMonth: boolean;
};

// rentLastDay: for a rent message, the day of the month its bill said to pay by (like 8). null for electricity.
export type PendingMessage = {
  tenant: DigestTenant;
  target: MessageTarget;
  amount: number;
  month: string;
  rentLastDay: number | null;
};
export type PhoneCall = { tenant: DigestTenant; what: "RENT" | "ELECTRICITY"; month: string; amount: number };
export type UnpaidRent = { tenant: DigestTenant; amount: number };
export type PalliBidyutDue = { tenant: DigestTenant; billId: string; month: string; amount: number; lastDate: string };
export type MoveOut = { tenant: DigestTenant; day: string; daysLeft: number };

export type Digest = {
  today: string;
  messages: PendingMessage[];
  phoneCalls: PhoneCall[];
  unpaidRent: UnpaidRent[];
  // The month whose electricity bill has not come yet, and for whom. Empty when nothing is missing.
  electricityMissing: { month: string; tenants: DigestTenant[] } | null;
  palliBidyutDue: PalliBidyutDue[];
  generateMissing: boolean;
  moveOuts: MoveOut[];
  toLetSigns: MoveOut[];
};

// Days ahead to warn about a move-out, and to ask for the to-let sign
export const MOVE_OUT_WARNING_DAYS = 7;
export const TO_LET_SIGN_DAYS = 30;
// The electricity paper bill comes from the 15th
const ELECTRICITY_FROM_DAY = 15;

export function isDigestEmpty(digest: Digest): boolean {
  return (
    digest.messages.length === 0 &&
    digest.phoneCalls.length === 0 &&
    digest.unpaidRent.length === 0 &&
    digest.electricityMissing === null &&
    digest.palliBidyutDue.length === 0 &&
    !digest.generateMissing &&
    digest.moveOuts.length === 0 &&
    digest.toLetSigns.length === 0
  );
}

export function buildDigest(
  data: DigestData,
  settings: ReminderSettings,
  today: string,
  electricityHiddenToday: boolean,
): Digest {
  const tenantsById = new Map(data.tenants.map((tenant) => [tenant.id, tenant]));
  const sent = new Map(data.sends.map((send) => [`${send.tenancyId}:${send.kind}:${send.month}`, send.sentOn]));
  const sentOn = (tenancyId: string, kind: TenantMessageKind, month: string) =>
    sent.get(`${tenancyId}:${kind}:${month}`) ?? null;

  const digest: Digest = {
    today,
    messages: [],
    phoneCalls: [],
    unpaidRent: [],
    electricityMissing: null,
    palliBidyutDue: [],
    generateMissing: false,
    moveOuts: [],
    toLetSigns: [],
  };
  const thisMonth = today.slice(0, 7);
  const day = dayOfMonth(today);

  // Rent, with that month's waste and wifi bills: tenants skip the waste bill when it is asked for on its own
  for (const charge of data.charges) {
    const tenant = tenantsById.get(charge.tenancyId);
    if (!tenant || charge.month > thisMonth) continue;
    const monthBills = data.bills.filter(
      (bill) => bill.tenancyId === charge.tenancyId && bill.month === charge.month && bill.type !== "ELECTRICITY",
    );
    const amount = unpaidRent(charge) + monthBills.reduce((total, bill) => total + unpaidBill(bill), 0);
    if (amount === 0) continue;

    // The month's own days, counted from the last day its bill gave (a later change of the setting
    // starts from the next month)
    const days = rentDaysOf(dayOfMonth(charge.lastDay), settings);
    if (charge.month < thisMonth || day >= days.phoneDay) {
      digest.phoneCalls.push({ tenant, what: "RENT", month: charge.month, amount });
      continue;
    }
    if (day > days.lastDay) {
      digest.unpaidRent.push({ tenant, amount });
    }
    const stage = rentStageOn(day, days);
    if (stage && sentOn(tenant.id, stage, charge.month) === null) {
      const target = { kind: stage, tenancyId: tenant.id, month: charge.month };
      digest.messages.push({ tenant, target, amount, month: charge.month, rentLastDay: days.lastDay });
    }
  }

  // Electricity: the bill's message, its reminder, a phone call after the tenant's last day,
  // and our own payment to Palli Bidyut
  for (const bill of data.bills) {
    const tenant = tenantsById.get(bill.tenancyId);
    if (!tenant || bill.type !== "ELECTRICITY" || bill.amount === 0) continue;
    const tenantDeadline = bill.palliBidyutLastDate
      ? tenantDeadlineOf(bill.palliBidyutLastDate, settings.electricityTenantDaysBefore)
      : null;

    const unpaid = unpaidBill(bill);
    if (unpaid > 0) {
      const stage = electricityStageOn(
        today,
        {
          tenantDeadline,
          sentNewOn: sentOn(tenant.id, "ELECTRICITY_NEW", bill.month),
          reminderSent: sentOn(tenant.id, "ELECTRICITY_REMINDER", bill.month) !== null,
        },
        settings.electricityReminderDaysBefore,
      );
      if (stage === "PHONE") {
        digest.phoneCalls.push({ tenant, what: "ELECTRICITY", month: bill.month, amount: unpaid });
      } else if (stage) {
        const target = { kind: stage, billId: bill.id };
        digest.messages.push({ tenant, target, amount: unpaid, month: bill.month, rentLastDay: null });
      }
    }

    // Once the tenant has paid, or their last day has come, the money should go to Palli Bidyut
    const tenantDayCame = tenantDeadline !== null && today >= tenantDeadline;
    if (bill.palliBidyutLastDate && !bill.paidToPalliBidyutOn && (unpaid === 0 || tenantDayCame)) {
      digest.palliBidyutDue.push({
        tenant,
        billId: bill.id,
        month: bill.month,
        amount: bill.amount,
        lastDate: bill.palliBidyutLastDate,
      });
    }
  }

  // From the 15th, last month's postpaid bills that have not been entered yet
  if (day >= ELECTRICITY_FROM_DAY && !electricityHiddenToday) {
    const lastMonth = addMonths(thisMonth, -1);
    const entered = new Set(
      data.bills.filter((bill) => bill.type === "ELECTRICITY" && bill.month === lastMonth).map((bill) => bill.tenancyId),
    );
    const missing = data.tenants.filter(
      (tenant) => tenant.meterType === "POSTPAID" && livedThereInMonth(tenant, lastMonth) && !entered.has(tenant.id),
    );
    if (missing.length > 0) {
      digest.electricityMissing = { month: lastMonth, tenants: missing };
    }
  }

  const living = data.tenants.filter((tenant) => tenant.status === "ACTIVE");
  digest.generateMissing = !data.hasChargesThisMonth && living.length > 0;

  for (const tenant of living) {
    if (!tenant.moveOutDate) continue;
    const moveOutDay = dateOnlyFromDate(tenant.moveOutDate);
    const moveOut = { tenant, day: moveOutDay, daysLeft: daysBetween(today, moveOutDay) };
    if (moveOut.daysLeft <= MOVE_OUT_WARNING_DAYS) digest.moveOuts.push(moveOut);
    if (!tenant.toLetPosted && moveOut.daysLeft >= 0 && moveOut.daysLeft <= TO_LET_SIGN_DAYS) {
      digest.toLetSigns.push(moveOut);
    }
  }

  digest.palliBidyutDue.sort((first, second) => first.lastDate.localeCompare(second.lastDate));
  digest.moveOuts.sort((first, second) => first.daysLeft - second.daysLeft);
  return digest;
}

// How far back the daily message looks for unpaid money. Older debts are left to the reports.
export function digestStartMonth(today: string): string {
  return addMonths(today.slice(0, 7), -6);
}
