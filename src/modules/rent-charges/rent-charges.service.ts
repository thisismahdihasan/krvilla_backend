import { BadRequestError, ConflictError, NotFoundError } from "../../lib/app-error";
import { dateFromDateOnly, dateOnlyFromDate } from "../../lib/date-only";
import { thisMonthInDhaka, todayInDhaka } from "../../lib/dhaka-time";
import { isUniqueViolation } from "../../lib/prisma-errors";
import { getReminderSettings } from "../reminders/reminders.settings.service";
import { generateFixedFeeBills } from "../utility-bills/utility-bills.service";
import {
  changeAmountWithAudit,
  createChargesWithAudit,
  findChargeDetail,
  findChargedTenancyIds,
  findMonthDueDate,
  findTenanciesThatPayRent,
  listCharges,
} from "./rent-charges.repository";
import {
  assertMonthNotTooFarAhead,
  assertNewAmountCoversPaid,
  dueDateOf,
  monthOf,
  monthStart,
  pickTenanciesToCharge,
  rentStatus,
  sumPaid,
} from "./rent-charges.rules";
import type { ChangeAmountBody, GenerateChargesBody, ListChargesQuery } from "./rent-charges.validation";

type ChargeSummaryRow = Awaited<ReturnType<typeof listCharges>>[number];
type ChargeDetailRow = NonNullable<Awaited<ReturnType<typeof findChargeDetail>>>;
type PaymentRow = ChargeDetailRow["payments"][number];

// The "generate this month's rent" button. Makes one charge for every tenant who pays rent that month,
// and their wifi and waste bills from their fixed fees.
// Pressing it again only adds the charges and bills that are still missing, so it never makes a double one.
export async function generateMonthCharges(actorId: string, body: GenerateChargesBody) {
  const thisMonth = thisMonthInDhaka();
  const month = body.month ?? thisMonth;
  assertMonthNotTooFarAhead(month, thisMonth);

  const tenancies = await findTenanciesThatPayRent();
  const alreadyCharged = await findChargedTenancyIds(monthStart(month));
  const toCharge = pickTenanciesToCharge(tenancies, month, alreadyCharged);
  const dueDate = dateFromDateOnly(await rentLastDayOf(month));

  try {
    await createChargesWithAudit(
      actorId,
      toCharge.map((tenancy) => ({
        tenancyId: tenancy.id,
        month: monthStart(month),
        dueDate,
        amountDue: tenancy.rentAmount,
      })),
    );
  } catch (error) {
    // Another admin pressed the same button at the same moment. The database kept only one charge each.
    if (isUniqueViolation(error)) {
      throw new ConflictError("This month's rent was just being created by someone else. Try again.");
    }
    throw error;
  }

  const bills = await generateFixedFeeBills(actorId, month);
  return {
    month,
    createdCount: toCharge.length,
    charges: await getCharges({ month }),
    billsCreatedCount: bills.createdCount,
    bills: bills.bills,
  };
}

// A month's last day to pay, like "2026-12-08". Once a month's rent is made, it keeps the last day its
// bill told the tenants, even if the setting changes later (a tenant added mid-month gets the same day).
// A month with no rent yet takes today's setting, so a change starts from the next month's bill.
export async function rentLastDayOf(month: string): Promise<string> {
  const given = await findMonthDueDate(monthStart(month));
  if (given) return dateOnlyFromDate(given);
  const { rentLastDay } = await getReminderSettings();
  return dateOnlyFromDate(dueDateOf(month, rentLastDay));
}

export async function getCharges(query: ListChargesQuery) {
  const rows = await listCharges({
    month: query.month ? monthStart(query.month) : undefined,
    tenancyId: query.tenancyId,
  });
  const charges = rows.map(formatSummary);
  return query.status ? charges.filter((charge) => charge.status === query.status) : charges;
}

export async function getCharge(id: string) {
  const charge = await findChargeOrThrow(id);
  return { ...formatSummary(charge), payments: charge.payments.map(formatPayment) };
}

// The month without its list of payments: total paid, remaining and status
export async function getChargeSummary(id: string) {
  return formatSummary(await findChargeOrThrow(id));
}

// For example a tenant who moved in on the 16th pays half. The old and new amount and the reason are logged.
export async function changeChargeAmount(actorId: string, id: string, body: ChangeAmountBody) {
  const found = await changeAmountWithAudit(actorId, id, body, (current) => {
    if (current.amountDue === body.amountDue) {
      throw new BadRequestError(`The amount is already ${body.amountDue} taka`);
    }
    assertNewAmountCoversPaid(body.amountDue, current.paidTotal);
  });
  if (!found) {
    throw new NotFoundError("Rent charge not found");
  }
  return getCharge(id);
}

async function findChargeOrThrow(id: string) {
  const charge = await findChargeDetail(id);
  if (!charge) {
    throw new NotFoundError("Rent charge not found");
  }
  return charge;
}

function formatSummary(row: ChargeSummaryRow) {
  const dueDay = dateOnlyFromDate(row.dueDate);
  const paidTotal = sumPaid(row.payments);
  return {
    id: row.id,
    month: monthOf(row.month),
    dueDate: dueDay,
    tenancy: row.tenancy,
    amountDue: row.amountDue,
    paidTotal,
    remaining: row.amountDue - paidTotal,
    status: rentStatus({ amountDue: row.amountDue, paidTotal, dueDay }, todayInDhaka()),
    note: row.note,
  };
}

export function formatPayment(row: PaymentRow) {
  const { voidedAt, voidReason, voidedBy, paidOn, receiptToken, ...rest } = row;
  const voided = voidedAt && voidReason && voidedBy ? { at: voidedAt, reason: voidReason, by: voidedBy } : null;
  // The token itself is not sent on its own: only as part of the receipt link
  return { ...rest, paidOn: dateOnlyFromDate(paidOn), voided, receiptPath: `/api/v1/receipts/${receiptToken}` };
}
