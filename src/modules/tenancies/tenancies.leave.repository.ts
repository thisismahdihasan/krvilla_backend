import { prisma } from "../../lib/prisma";

// Queries for "Mark as left"

export function findTenancyForLeave(id: string) {
  return prisma.tenancy.findUnique({
    where: { id },
    select: {
      status: true,
      moveInDate: true,
      moveOutDate: true,
      advance: { select: { status: true } },
      _count: { select: { subTenancies: { where: { status: "ACTIVE" } } } },
    },
  });
}

// Changes the status only if the tenant is still ACTIVE. Returns false when someone else marked them first.
// Their rent charges, payments, advance and documents all stay.
export function markLeftWithAudit(
  actorId: string,
  id: string,
  moveOutDate: Date,
  details: { moveOutDate: { from: string | null; to: string } },
) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.tenancy.updateMany({
      where: { id, status: "ACTIVE" },
      data: { status: "LEFT", moveOutDate },
    });
    if (result.count === 0) return false;

    await tx.auditLog.create({
      data: {
        actorId,
        entity: "TENANCY",
        entityId: id,
        action: "UPDATED",
        details: { status: { from: "ACTIVE", to: "LEFT" }, ...details },
      },
      select: { id: true },
    });
    return true;
  });
}

// Queries for undoing "Mark as left"

export function findTenancyForUndoLeave(id: string) {
  return prisma.tenancy.findUnique({
    where: { id },
    select: {
      status: true,
      flatId: true,
      mainTenancyId: true,
      mainTenancy: { select: { status: true } },
    },
  });
}

// Brings the tenant back to ACTIVE only if they are still LEFT. Returns false when someone else undid it first.
// Nothing else changes: the move-out day, money records and documents stay as they are.
// The database allows one ACTIVE main tenant per flat, so a clash here throws a unique error.
export function undoLeftWithAudit(actorId: string, id: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.tenancy.updateMany({ where: { id, status: "LEFT" }, data: { status: "ACTIVE" } });
    if (result.count === 0) return false;

    await tx.auditLog.create({
      data: {
        actorId,
        entity: "TENANCY",
        entityId: id,
        action: "UPDATED",
        details: { status: { from: "LEFT", to: "ACTIVE" }, undo: "Mark as left", reason },
      },
      select: { id: true },
    });
    return true;
  });
}
