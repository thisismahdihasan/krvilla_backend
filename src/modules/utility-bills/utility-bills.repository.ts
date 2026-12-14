import type { Prisma } from "../../generated/prisma/client";
import type { UtilityType } from "../../generated/prisma/enums";
import { dateFromDateOnly } from "../../lib/date-only";
import { prisma } from "../../lib/prisma";

const adminSelect = { id: true, name: true } as const;

export const billPaymentSelect = {
  id: true,
  amount: true,
  source: true,
  paidOn: true,
  transactionRef: true,
  note: true,
  recordedBy: { select: adminSelect },
  createdAt: true,
  voidedAt: true,
  voidReason: true,
  voidedBy: { select: adminSelect },
} as const;

const billSelect = {
  id: true,
  type: true,
  month: true,
  amount: true,
  note: true,
  palliBidyutLastDate: true,
  paidToPalliBidyutOn: true,
  tenancy: {
    select: { id: true, nameEn: true, nameBn: true, flat: { select: { code: true, electricityBillId: true } } },
  },
  payments: { select: billPaymentSelect, orderBy: { createdAt: "asc" } },
} as const;

export type NewBill = {
  tenancyId: string;
  type: UtilityType;
  month: Date;
  amount: number;
  // Electricity only
  palliBidyutLastDate?: Date;
};

export function listBills(filter: { month?: Date; tenancyId?: string; type?: UtilityType }) {
  return prisma.utilityBill.findMany({
    where: filter,
    select: billSelect,
    orderBy: [{ month: "desc" }, { tenancy: { flat: { code: "asc" } } }, { type: "asc" }],
  });
}

export function findBill(id: string) {
  return prisma.utilityBill.findUnique({ where: { id }, select: billSelect });
}

export function findTenancyForElectricity(id: string) {
  return prisma.tenancy.findUnique({
    where: { id },
    select: { id: true, mainTenancyId: true, meterType: true, moveInDate: true, moveOutDate: true },
  });
}

// Main tenants who live here now, with their fixed fees. A sublet tenant pays the main tenant, like rent.
export function findTenanciesWithFixedFees() {
  return prisma.tenancy.findMany({
    where: { status: "ACTIVE", mainTenancyId: null },
    select: {
      id: true,
      moveInDate: true,
      moveOutDate: true,
      hasWifi: true,
      wifiFee: true,
      hasWaste: true,
      wasteFee: true,
    },
  });
}

export function findBillsOfMonth(month: Date, types: UtilityType[]) {
  return prisma.utilityBill.findMany({ where: { month, type: { in: types } }, select: { tenancyId: true, type: true } });
}

// All new bills and their audit rows are saved together or not at all. Returns the new bills' ids.
export function createBillsWithAudit(actorId: string, bills: NewBill[]) {
  return prisma.$transaction(async (tx) => {
    const ids: string[] = [];
    for (const bill of bills) {
      const created = await tx.utilityBill.create({ data: bill, select: { id: true } });
      await tx.auditLog.create({
        data: {
          actorId,
          entity: "UTILITY_BILL",
          entityId: created.id,
          action: "CREATED",
          details: { tenancyId: bill.tenancyId, type: bill.type, amount: bill.amount },
        },
        select: { id: true },
      });
      ids.push(created.id);
    }
    return ids;
  });
}

export type BillState = { amount: number; isPaid: boolean };

// Locks the bill's row until the transaction ends, then reads its amount and whether it is paid.
// Two admins paying or changing the same bill at the same moment are then checked one after the other.
export async function lockBillAndReadState(tx: Prisma.TransactionClient, billId: string): Promise<BillState | null> {
  const locked = await tx.$queryRaw<{ amount: number }[]>`
    SELECT "amount" FROM "UtilityBill" WHERE "id" = ${billId} FOR UPDATE`;
  const bill = locked[0];
  if (!bill) return null;

  const paidCount = await tx.utilityBillPayment.count({ where: { utilityBillId: billId, voidedAt: null } });
  return { amount: bill.amount, isPaid: paidCount > 0 };
}

// checkChange runs while the row is locked and throws to stop the change.
// Returns false when the bill does not exist.
export function changeBillAmountWithAudit(
  actorId: string,
  billId: string,
  change: { amount: number; reason: string },
  checkChange: (current: BillState) => void,
) {
  return prisma.$transaction(async (tx) => {
    const current = await lockBillAndReadState(tx, billId);
    if (!current) return false;
    checkChange(current);

    // The reason is also kept on the bill, so it shows next to the amount later
    await tx.utilityBill.update({
      where: { id: billId },
      data: { amount: change.amount, note: change.reason },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        entity: "UTILITY_BILL",
        entityId: billId,
        action: "BILL_AMOUNT_CHANGED",
        details: { from: current.amount, to: change.amount, reason: change.reason },
      },
      select: { id: true },
    });
    return true;
  });
}

export function findBillForPalliBidyut(id: string) {
  return prisma.utilityBill.findUnique({
    where: { id },
    select: { id: true, type: true, month: true, palliBidyutLastDate: true, paidToPalliBidyutOn: true },
  });
}

// The Palli Bidyut last date or the day we paid Palli Bidyut, with the old and new values in the audit log.
// Days are text like "2027-01-05". actorId is empty when the owner pressed "জমা দিয়েছি" in Telegram
// (there is no admin login there).
export type PalliBidyutDays = { lastDate?: string; paidOn?: string | null };

export function updatePalliBidyutWithAudit(
  actorId: string | null,
  billId: string,
  change: PalliBidyutDays,
  before: { lastDate: string | null; paidOn: string | null },
) {
  const data = {
    palliBidyutLastDate: change.lastDate === undefined ? undefined : dateFromDateOnly(change.lastDate),
    paidToPalliBidyutOn:
      change.paidOn === undefined ? undefined : change.paidOn === null ? null : dateFromDateOnly(change.paidOn),
  };
  return prisma.$transaction(async (tx) => {
    await tx.utilityBill.update({ where: { id: billId }, data, select: { id: true } });
    await tx.auditLog.create({
      data: {
        actorId,
        entity: "UTILITY_BILL",
        entityId: billId,
        action: "UPDATED",
        details: { palliBidyut: { before, after: change }, from: actorId ? "admin" : "telegram" },
      },
      select: { id: true },
    });
  });
}
