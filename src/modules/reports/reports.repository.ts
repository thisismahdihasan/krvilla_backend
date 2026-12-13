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
