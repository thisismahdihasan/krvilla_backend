import { prisma } from "../../lib/prisma";

// Everything the daily Telegram message is worked out from, read in one go.
// fromMonth: how far back to look (the first day of a month). thisMonth: the first day of this month.
export async function findDigestRows(fromMonth: Date, thisMonth: Date) {
  const [tenancies, charges, bills, sends, chargesThisMonth] = await Promise.all([
    // Main tenants living here, and those who left lately (their last bills can still be unpaid)
    prisma.tenancy.findMany({
      where: { mainTenancyId: null, OR: [{ status: "ACTIVE" }, { moveOutDate: { gte: fromMonth } }] },
      select: {
        id: true,
        nameEn: true,
        nameBn: true,
        phone: true,
        status: true,
        meterType: true,
        moveInDate: true,
        moveOutDate: true,
        toLetPosted: true,
        flat: { select: { code: true, electricityBillId: true } },
      },
      orderBy: { flat: { code: "asc" } },
    }),
    prisma.rentCharge.findMany({
      where: { month: { gte: fromMonth }, tenancy: { mainTenancyId: null } },
      select: {
        tenancyId: true,
        month: true,
        amountDue: true,
        dueDate: true,
        payments: { select: { amount: true, voidedAt: true } },
      },
    }),
    prisma.utilityBill.findMany({
      where: { month: { gte: fromMonth } },
      select: {
        id: true,
        tenancyId: true,
        type: true,
        month: true,
        amount: true,
        palliBidyutLastDate: true,
        paidToPalliBidyutOn: true,
        payments: { select: { voidedAt: true } },
      },
    }),
    prisma.tenantMessageSend.findMany({
      where: { month: { gte: fromMonth } },
      select: { tenancyId: true, kind: true, month: true, sentOn: true },
    }),
    prisma.rentCharge.count({ where: { month: thisMonth } }),
  ]);
  return { tenancies, charges, bills, sends, chargesThisMonth };
}

// The ids behind a "পাঠিয়েছি" or WhatsApp button for an electricity message
export function findBillOwner(billId: string) {
  return prisma.utilityBill.findUnique({ where: { id: billId }, select: { tenancyId: true, month: true, type: true } });
}

// "সাইন লাগিয়েছি": the to-let sign is up. Logged like any other change, with no admin (it came from Telegram).
export function markToLetPosted(tenancyId: string) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.tenancy.updateMany({ where: { id: tenancyId }, data: { toLetPosted: true } });
    if (count === 0) return false;
    await tx.auditLog.create({
      data: {
        actorId: null,
        entity: "TENANCY",
        entityId: tenancyId,
        action: "UPDATED",
        details: { toLetPosted: true, from: "telegram" },
      },
      select: { id: true },
    });
    return true;
  });
}
