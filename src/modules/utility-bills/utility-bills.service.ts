import { ConflictError, NotFoundError } from "../../lib/app-error";
import { assertNotAfterToday, dateFromDateOnly, dateOnlyFromDate } from "../../lib/date-only";
import { thisMonthInDhaka, todayInDhaka } from "../../lib/dhaka-time";
import { isUniqueViolation } from "../../lib/prisma-errors";
import { tenantDeadlineOf } from "../reminders/reminders.rules";
import { getReminderSettings } from "../reminders/reminders.settings.service";
import { monthOf, monthStart } from "../rent-charges/rent-charges.rules";
import {
  changeBillAmountWithAudit,
  createBillsWithAudit,
  findBill,
  findBillForPalliBidyut,
  findBillsOfMonth,
  findTenanciesWithFixedFees,
  findTenancyForElectricity,
  listBills,
  type PalliBidyutDays,
  updatePalliBidyutWithAudit,
} from "./utility-bills.repository";
import {
  assertCanChangeAmount,
  assertCanEnterElectricity,
  assertIsElectricity,
  assertPalliBidyutLastDate,
  billKey,
  billStatus,
  findCurrentPayment,
  pickFixedFeeBills,
} from "./utility-bills.rules";
import type {
  ChangeBillAmountBody,
  EnterElectricityBody,
  ListBillsQuery,
  PalliBidyutBody,
} from "./utility-bills.validation";

type BillRow = NonNullable<Awaited<ReturnType<typeof findBill>>>;
type BillPaymentRow = BillRow["payments"][number];

export async function getBills(query: ListBillsQuery) {
  const rows = await listBills({
    month: query.month ? monthStart(query.month) : undefined,
    tenancyId: query.tenancyId,
    type: query.type,
  });
  const { electricityTenantDaysBefore } = await getReminderSettings();
  const bills = rows.map((row) => formatSummary(row, electricityTenantDaysBefore));
  return query.status ? bills.filter((bill) => bill.status === query.status) : bills;
}

export async function getBill(id: string) {
  const bill = await findBill(id);
  if (!bill) {
    throw new NotFoundError("Bill not found");
  }
  const { electricityTenantDaysBefore } = await getReminderSettings();
  return { ...formatSummary(bill, electricityTenantDaysBefore), payments: bill.payments.map(formatBillPayment) };
}

// Postpaid electricity: the admin types in the amount and Palli Bidyut's last date from the paper bill,
// once per month
export async function enterElectricityBill(actorId: string, body: EnterElectricityBody) {
  const tenancy = await findTenancyForElectricity(body.tenancyId);
  if (!tenancy) {
    throw new NotFoundError("Tenant not found");
  }
  assertCanEnterElectricity(tenancy, body.month, thisMonthInDhaka());
  assertPalliBidyutLastDate(body.month, body.palliBidyutLastDate);

  try {
    const [billId] = await createBillsWithAudit(actorId, [
      {
        tenancyId: tenancy.id,
        type: "ELECTRICITY",
        month: monthStart(body.month),
        amount: body.amount,
        palliBidyutLastDate: dateFromDateOnly(body.palliBidyutLastDate),
      },
    ]);
    // One bill was sent, so there is always one id back
    return await getBill(billId ?? "");
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError(`The electricity bill for ${body.month} is already entered. Change its amount instead.`);
    }
    throw error;
  }
}

// Part of the "generate this month's rent" button: wifi and waste bills from each main tenant's fees.
// Pressing it again only adds the bills that are still missing, never a double bill.
// The rent button checks the month before calling this.
export async function generateFixedFeeBills(actorId: string, month: string) {
  const tenancies = await findTenanciesWithFixedFees();
  const existing = await findBillsOfMonth(monthStart(month), ["WIFI", "WASTE"]);
  const existingKeys = new Set(existing.map((bill) => billKey(bill.tenancyId, bill.type)));
  const toCreate = pickFixedFeeBills(tenancies, month, existingKeys);

  try {
    await createBillsWithAudit(
      actorId,
      toCreate.map((bill) => ({ ...bill, month: monthStart(month) })),
    );
  } catch (error) {
    // Another admin pressed the same button at the same moment. The database kept only one bill each.
    if (isUniqueViolation(error)) {
      throw new ConflictError("This month's bills were just being created by someone else. Try again.");
    }
    throw error;
  }
  return { createdCount: toCreate.length, bills: await getBills({ month }) };
}

// For example the paper bill says 1530 but 1350 was typed, or 0 for a bill entered by mistake.
// Only while the bill is unpaid. The old and new amount and the reason are logged.
export async function changeBillAmount(actorId: string, id: string, body: ChangeBillAmountBody) {
  const found = await changeBillAmountWithAudit(actorId, id, body, (current) =>
    assertCanChangeAmount(current, body.amount),
  );
  if (!found) {
    throw new NotFoundError("Bill not found");
  }
  return getBill(id);
}

// Fix Palli Bidyut's last date, or mark the day we paid Palli Bidyut ourselves (null takes it back).
// actorId is empty for the "জমা দিয়েছি" button in Telegram.
export async function updatePalliBidyut(actorId: string | null, id: string, body: PalliBidyutBody) {
  const bill = await findBillForPalliBidyut(id);
  if (!bill) {
    throw new NotFoundError("Bill not found");
  }
  assertIsElectricity(bill.type);
  if (body.lastDate !== undefined) {
    assertPalliBidyutLastDate(monthOf(bill.month), body.lastDate);
  }
  if (body.paidOn) {
    assertNotAfterToday("The Palli Bidyut payment day", body.paidOn, todayInDhaka());
  }

  const change: PalliBidyutDays = { lastDate: body.lastDate, paidOn: body.paidOn };
  const before = {
    lastDate: bill.palliBidyutLastDate ? dateOnlyFromDate(bill.palliBidyutLastDate) : null,
    paidOn: bill.paidToPalliBidyutOn ? dateOnlyFromDate(bill.paidToPalliBidyutOn) : null,
  };
  await updatePalliBidyutWithAudit(actorId, id, change, before);
  return getBill(id);
}

// tenantDaysBefore is the reminder setting: the tenant's last day is that many days before Palli Bidyut's
function formatSummary(row: BillRow, tenantDaysBefore: number) {
  const payment = findCurrentPayment(row.payments);
  const lastDate = row.palliBidyutLastDate ? dateOnlyFromDate(row.palliBidyutLastDate) : null;
  return {
    id: row.id,
    type: row.type,
    month: monthOf(row.month),
    tenancy: row.tenancy,
    amount: row.amount,
    status: billStatus(row.amount, payment !== null),
    paidOn: payment ? dateOnlyFromDate(payment.paidOn) : null,
    note: row.note,
    palliBidyut: lastDate
      ? {
          lastDate,
          tenantDeadline: tenantDeadlineOf(lastDate, tenantDaysBefore),
          paidOn: row.paidToPalliBidyutOn ? dateOnlyFromDate(row.paidToPalliBidyutOn) : null,
        }
      : null,
  };
}

function formatBillPayment(row: BillPaymentRow) {
  const { voidedAt, voidReason, voidedBy, paidOn, ...rest } = row;
  const voided = voidedAt && voidReason && voidedBy ? { at: voidedAt, reason: voidReason, by: voidedBy } : null;
  return { ...rest, paidOn: dateOnlyFromDate(paidOn), voided };
}
