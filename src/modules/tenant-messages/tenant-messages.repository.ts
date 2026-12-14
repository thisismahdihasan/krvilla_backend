import { prisma } from "../../lib/prisma";

const tenantSelect = {
  id: true,
  nameEn: true,
  nameBn: true,
  phone: true,
  flat: { select: { code: true } },
} as const;

// Only what is needed to work out whether something is paid
const voidedOnly = { select: { voidedAt: true } } as const;
const amountAndVoided = { select: { amount: true, voidedAt: true } } as const;

export function findTenancyForMessage(id: string) {
  return prisma.tenancy.findUnique({ where: { id }, select: { ...tenantSelect, mainTenancyId: true } });
}

// The tenant's rent charge and utility bills of one month
export async function findMonthMoney(tenancyId: string, month: Date) {
  const [charge, bills] = await Promise.all([
    prisma.rentCharge.findUnique({
      where: { tenancyId_month: { tenancyId, month } },
      select: { amountDue: true, payments: amountAndVoided },
    }),
    prisma.utilityBill.findMany({
      where: { tenancyId, month },
      select: { type: true, amount: true, payments: voidedOnly },
    }),
  ]);
  return { charge, bills };
}

export function findBillForMessage(id: string) {
  return prisma.utilityBill.findUnique({
    where: { id },
    select: { id: true, type: true, month: true, amount: true, payments: voidedOnly, tenancy: { select: tenantSelect } },
  });
}

export function findPaymentForMessage(id: string) {
  return prisma.rentPayment.findUnique({
    where: { id },
    select: {
      id: true,
      amount: true,
      source: true,
      receiptToken: true,
      receiptLanguage: true,
      voidedAt: true,
      rentCharge: { select: { month: true, tenancy: { select: tenantSelect } } },
    },
  });
}
