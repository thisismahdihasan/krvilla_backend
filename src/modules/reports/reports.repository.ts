import { prisma } from "../../lib/prisma";

// Each query reads the days from start up to (not including) end

// Voided payments never count as money received
export function findPaymentsBetween(start: Date, end: Date) {
  return prisma.rentPayment.findMany({
    where: { paidOn: { gte: start, lt: end }, voidedAt: null },
    select: { paidOn: true, amount: true, source: true },
  });
}

export function findAdvancesReceivedBetween(start: Date, end: Date) {
  return prisma.advance.findMany({
    where: { receivedOn: { gte: start, lt: end } },
    select: { receivedOn: true, amount: true },
  });
}

export function findAdvanceRefundsBetween(start: Date, end: Date) {
  return prisma.advance.findMany({
    where: { refundedOn: { gte: start, lt: end } },
    select: { refundedOn: true, refundAmount: true },
  });
}

// Advances we kept money from (forfeited, or not all given back), by the day that was decided
export function findAdvancesKeptBetween(start: Date, end: Date) {
  return prisma.advance.findMany({
    where: { settledOn: { gte: start, lt: end }, keptAmount: { not: null } },
    select: {
      status: true,
      settledOn: true,
      keptAmount: true,
      settledNote: true,
      tenancy: { select: { id: true, nameEn: true, flat: { select: { code: true } } } },
    },
    orderBy: { settledOn: "desc" },
  });
}

// Bills marked paid, by the day the money came. Voided ones never count.
export async function findBillPaymentsBetween(start: Date, end: Date) {
  const rows = await prisma.utilityBillPayment.findMany({
    where: { paidOn: { gte: start, lt: end }, voidedAt: null },
    select: { paidOn: true, amount: true, source: true, utilityBill: { select: { type: true } } },
  });
  return rows.map((row) => ({
    paidOn: row.paidOn,
    amount: row.amount,
    source: row.source,
    type: row.utilityBill.type,
  }));
}
