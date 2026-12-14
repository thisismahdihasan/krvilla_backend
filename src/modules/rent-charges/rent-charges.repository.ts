import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";

const tenancySelect = {
  id: true,
  nameEn: true,
  nameBn: true,
  flat: { select: { code: true } },
} as const;

const adminSelect = { id: true, name: true } as const;

// Every field of a payment that a response shows. The receipt token is only used to build the receipt link.
export const paymentSelect = {
  id: true,
  amount: true,
  source: true,
  paidOn: true,
  transactionRef: true,
  note: true,
  receiptLanguage: true,
  receiptToken: true,
  recordedBy: { select: adminSelect },
  createdAt: true,
  voidedAt: true,
  voidReason: true,
  voidedBy: { select: adminSelect },
} as const;

const summarySelect = {
  id: true,
  month: true,
  dueDate: true,
  amountDue: true,
  note: true,
  tenancy: { select: tenancySelect },
  // Only what is needed to add up the total paid
  payments: { select: { amount: true, voidedAt: true } },
} as const;

const detailSelect = {
  ...summarySelect,
  payments: { select: paymentSelect, orderBy: { createdAt: "asc" } },
} as const;

export type NewCharge = {
  tenancyId: string;
  month: Date;
  dueDate: Date;
  amountDue: number;
};

export type ChargeTotals = {
  amountDue: number;
  paidTotal: number;
};

// Main tenants who live here now. A sublet tenant pays the main tenant, not us.
export function findTenanciesThatPayRent() {
  return prisma.tenancy.findMany({
    where: { status: "ACTIVE", mainTenancyId: null },
    select: { id: true, rentAmount: true, moveInDate: true, moveOutDate: true },
  });
}

export async function findChargedTenancyIds(month: Date) {
  const rows = await prisma.rentCharge.findMany({ where: { month }, select: { tenancyId: true } });
  return new Set(rows.map((row) => row.tenancyId));
}

// The last day to pay already given to a month's charges, if any were made
export async function findMonthDueDate(month: Date): Promise<Date | null> {
  const charge = await prisma.rentCharge.findFirst({ where: { month }, select: { dueDate: true } });
  return charge?.dueDate ?? null;
}

// All new charges and their audit rows are saved together or not at all
export function createChargesWithAudit(actorId: string, charges: NewCharge[]) {
  return prisma.$transaction(async (tx) => {
    for (const charge of charges) {
      const created = await tx.rentCharge.create({ data: charge, select: { id: true } });
      await tx.auditLog.create({
        data: {
          actorId,
          entity: "RENT_CHARGE",
          entityId: created.id,
          action: "CREATED",
          details: { tenancyId: charge.tenancyId, amountDue: charge.amountDue },
        },
        select: { id: true },
      });
    }
  });
}

export function listCharges(filter: { month?: Date; tenancyId?: string }) {
  return prisma.rentCharge.findMany({
    where: filter,
    select: summarySelect,
    orderBy: [{ month: "desc" }, { tenancy: { flat: { code: "asc" } } }],
  });
}

export function findChargeDetail(id: string) {
  return prisma.rentCharge.findUnique({ where: { id }, select: detailSelect });
}

// Locks the month's row until the transaction ends, then reads its totals.
// Two admins saving a payment for the same month at the same moment are then checked one after the other,
// so together they can never pay more than the month's amount.
export async function lockChargeAndReadTotals(
  tx: Prisma.TransactionClient,
  chargeId: string,
): Promise<ChargeTotals | null> {
  const locked = await tx.$queryRaw<{ amountDue: number }[]>`
    SELECT "amountDue" FROM "RentCharge" WHERE "id" = ${chargeId} FOR UPDATE`;
  const charge = locked[0];
  if (!charge) return null;

  const paid = await tx.rentPayment.aggregate({
    where: { rentChargeId: chargeId, voidedAt: null },
    _sum: { amount: true },
  });
  return { amountDue: charge.amountDue, paidTotal: paid._sum.amount ?? 0 };
}

// checkChange runs while the row is locked and throws to stop the change.
// Returns false when the charge does not exist.
export function changeAmountWithAudit(
  actorId: string,
  chargeId: string,
  change: { amountDue: number; reason: string },
  checkChange: (current: ChargeTotals) => void,
) {
  return prisma.$transaction(async (tx) => {
    const current = await lockChargeAndReadTotals(tx, chargeId);
    if (!current) return false;
    checkChange(current);

    // The reason is also kept on the month, so it shows next to the amount later
    await tx.rentCharge.update({
      where: { id: chargeId },
      data: { amountDue: change.amountDue, note: change.reason },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        entity: "RENT_CHARGE",
        entityId: chargeId,
        action: "RENT_AMOUNT_CHANGED",
        details: { from: current.amountDue, to: change.amountDue, reason: change.reason },
      },
      select: { id: true },
    });
    return true;
  });
}
