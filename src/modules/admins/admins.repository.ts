import type { UserStatus } from "../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";

const adminSelect = { id: true, name: true, email: true, status: true, mustChangePassword: true, createdAt: true } as const;

export async function emailIsTaken(email: string): Promise<boolean> {
  const count = await prisma.user.count({ where: { email } });
  return count > 0;
}

export function listAdmins() {
  return prisma.user.findMany({ where: { role: "ADMIN" }, select: adminSelect, orderBy: { createdAt: "asc" } });
}

export function findAdmin(id: string) {
  return prisma.user.findFirst({ where: { id, role: "ADMIN" }, select: adminSelect });
}

// The new admin and the audit row are saved together or not at all.
// The super admin chose the first password, so the admin must choose their own at the first login.
export function createAdminWithAudit(
  actorId: string,
  data: { name: string; email: string; passwordHash: string },
) {
  return prisma.$transaction(async (tx) => {
    const admin = await tx.user.create({
      data: { ...data, role: "ADMIN", status: "APPROVED", mustChangePassword: true },
      select: adminSelect,
    });
    await tx.auditLog.create({
      data: { actorId, entity: "USER", entityId: admin.id, action: "CREATED", details: { role: "ADMIN" } },
      select: { id: true },
    });
    return admin;
  });
}

export function updateAdminStatusWithAudit(
  actorId: string,
  id: string,
  from: UserStatus,
  to: UserStatus,
) {
  return prisma.$transaction(async (tx) => {
    const admin = await tx.user.update({ where: { id }, data: { status: to }, select: adminSelect });
    await tx.auditLog.create({
      data: { actorId, entity: "USER", entityId: id, action: "UPDATED", details: { status: { from, to } } },
      select: { id: true },
    });
    return admin;
  });
}
