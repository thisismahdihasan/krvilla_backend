import { prisma } from "../../lib/prisma";

// Everything one receipt shows, found by its long random token
export function findPaymentForReceipt(receiptToken: string) {
  return prisma.rentPayment.findUnique({
    where: { receiptToken },
    select: {
      id: true,
      amount: true,
      source: true,
      paidOn: true,
      transactionRef: true,
      receiptLanguage: true,
      voidedAt: true,
      voidReason: true,
      rentCharge: {
        select: {
          month: true,
          amountDue: true,
          tenancy: { select: { nameEn: true, nameBn: true, flat: { select: { code: true } } } },
          // Only what is needed to work out "paid before"
          payments: { select: { id: true, amount: true, createdAt: true, voidedAt: true } },
        },
      },
    },
  });
}
