import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";

const advanceSelect = {
  id: true,
  tenancyId: true,
  amount: true,
  status: true,
  receivedOn: true,
  settledOn: true,
  note: true,
  refundAmount: true,
  refundedOn: true,
  settledNote: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type NewAdvance = {
  tenancyId: string;
  amount: number;
  receivedOn: Date;
  note: string | null;
};

export type AdvanceFix = {
  amount?: number;
  receivedOn?: Date;
  note?: string | null;
};

export function findTenancyForAdvance(tenancyId: string) {
  return prisma.tenancy.findUnique({
    where: { id: tenancyId },
    select: { id: true, status: true, mainTenancyId: true },
  });
}

export function findAdvance(tenancyId: string) {
  return prisma.advance.findUnique({ where: { tenancyId }, select: advanceSelect });
}

// Taka of the advance that paid rent: the adjustment payments that are not voided
export async function sumAdvanceUsedForRent(tenancyId: string) {
  const used = await prisma.rentPayment.aggregate({
    where: { rentCharge: { tenancyId }, source: "ADVANCE_ADJUSTMENT", voidedAt: null },
    _sum: { amount: true },
  });
  return used._sum.amount ?? 0;
}

export function findChargeIdOfMonth(tenancyId: string, month: Date) {
  return prisma.rentCharge.findUnique({
    where: { tenancyId_month: { tenancyId, month } },
    select: { id: true },
  });
}

export function createAdvanceWithAudit(actorId: string, data: NewAdvance) {
  return prisma.$transaction(async (tx) => {
    const advance = await tx.advance.create({ data, select: advanceSelect });
    await tx.auditLog.create({
      data: {
        actorId,
        entity: "ADVANCE",
        entityId: advance.id,
        action: "CREATED",
        details: { tenancyId: data.tenancyId, amount: data.amount },
      },
      select: { id: true },
    });
    return advance;
  });
}

// Changes the advance only while it is still HELD. Returns false when it was adjusted or forfeited meanwhile.
export function fixAdvanceWithAudit(
  actorId: string,
  advanceId: string,
  fix: AdvanceFix,
  details: Prisma.InputJsonObject,
) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.advance.updateMany({ where: { id: advanceId, status: "HELD" }, data: fix });
    if (result.count === 0) return false;

    await tx.auditLog.create({
      data: { actorId, entity: "ADVANCE", entityId: advanceId, action: "UPDATED", details },
      select: { id: true },
    });
    return true;
  });
}

// Keeps the advance because the tenant left without notice. Only a HELD advance.
// Returns false when it was adjusted or forfeited meanwhile.
export function forfeitAdvanceWithAudit(
  actorId: string,
  advanceId: string,
  forfeit: { reason: string; forfeitedOn: Date },
) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.advance.updateMany({
      where: { id: advanceId, status: "HELD" },
      data: { status: "FORFEITED", settledOn: forfeit.forfeitedOn, settledNote: forfeit.reason },
    });
    if (result.count === 0) return false;

    await tx.auditLog.create({
      data: {
        actorId,
        entity: "ADVANCE",
        entityId: advanceId,
        action: "ADVANCE_FORFEITED",
        details: { reason: forfeit.reason },
      },
      select: { id: true },
    });
    return true;
  });
}

// Gives the advance back. Only a HELD advance. Returns false when it was adjusted, forfeited or refunded meanwhile.
export function refundAdvanceWithAudit(
  actorId: string,
  advanceId: string,
  refund: { amount: number; refundedOn: Date; note: string | null; keptAmount: number },
) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.advance.updateMany({
      where: { id: advanceId, status: "HELD" },
      data: {
        status: "REFUNDED",
        settledOn: refund.refundedOn,
        refundAmount: refund.amount,
        refundedOn: refund.refundedOn,
        settledNote: refund.note,
      },
    });
    if (result.count === 0) return false;

    await tx.auditLog.create({
      data: {
        actorId,
        entity: "ADVANCE",
        entityId: advanceId,
        action: "ADVANCE_REFUNDED",
        details: { refundAmount: refund.amount, keptAmount: refund.keptAmount, note: refund.note },
      },
      select: { id: true },
    });
    return true;
  });
}
