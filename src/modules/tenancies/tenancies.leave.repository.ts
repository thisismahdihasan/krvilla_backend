import { prisma } from "../../lib/prisma";

// Queries for "Mark as left"

export function findTenancyForLeave(id: string) {
  return prisma.tenancy.findUnique({
    where: { id },
    select: {
      status: true,
      moveInDate: true,
      moveOutDate: true,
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
