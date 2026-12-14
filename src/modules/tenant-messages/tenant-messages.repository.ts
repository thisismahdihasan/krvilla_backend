import { prisma } from "../../lib/prisma";

const tenantSelect = {
  id: true,
  nameEn: true,
  nameBn: true,
  gender: true,
  language: true,
  phone: true,
  flat: { select: { code: true } },
} as const;

// Only what is needed to work out whether something is paid
const voidedOnly = { select: { voidedAt: true } } as const;
const amountAndVoided = { select: { amount: true, voidedAt: true } } as const;

export function findTenancyForMessage(id: string) {
  return prisma.tenancy.findUnique({ where: { id }, select: { ...tenantSelect, mainTenancyId: true } });
}

// The tenant's rent charge and wifi and waste bills of one month, and all their electricity bills.
// Electricity is not looked up by month, because the paper bill comes a month late.
export async function findMonthMoney(tenancyId: string, month: Date) {
  const [charge, monthBills, electricityBills] = await Promise.all([
    prisma.rentCharge.findUnique({
      where: { tenancyId_month: { tenancyId, month } },
      select: { amountDue: true, dueDate: true, payments: amountAndVoided },
    }),
    prisma.utilityBill.findMany({
      where: { tenancyId, month, type: { in: ["WIFI", "WASTE"] } },
      select: { type: true, amount: true, payments: voidedOnly },
    }),
    prisma.utilityBill.findMany({
      where: { tenancyId, type: "ELECTRICITY" },
      select: { type: true, month: true, amount: true, payments: voidedOnly },
    }),
  ]);
  return { charge, monthBills, electricityBills };
}

export function findBillForMessage(id: string) {
  return prisma.utilityBill.findUnique({
    where: { id },
    select: {
      id: true,
      type: true,
      month: true,
      amount: true,
      palliBidyutLastDate: true,
      payments: voidedOnly,
      tenancy: { select: tenantSelect },
    },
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
