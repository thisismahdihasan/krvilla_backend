import type { AuditAction } from "../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";

const userSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  status: true,
  tokenVersion: true,
  mustChangePassword: true,
} as const;

export function findUserForLogin(email: string) {
  return prisma.user.findUnique({ where: { email }, select: { ...userSelect, passwordHash: true } });
}

export function findUserById(id: string) {
  return prisma.user.findUnique({ where: { id }, select: userSelect });
}

export function findPasswordHash(id: string) {
  return prisma.user.findUnique({ where: { id }, select: { passwordHash: true } });
}

export type PasswordUpdate = {
  userId: string;
  passwordHash: string;
  mustChangePassword: boolean;
  // Who did it. Null when a GitHub workflow did it.
  actorId: string | null;
  action: Extract<AuditAction, "PASSWORD_CHANGED" | "PASSWORD_RESET">;
};

// Saves the new password and raises tokenVersion, so every login made before stops working.
// The password itself is never written to the audit log.
export function savePasswordWithAudit(update: PasswordUpdate) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: update.userId },
      data: {
        passwordHash: update.passwordHash,
        mustChangePassword: update.mustChangePassword,
        tokenVersion: { increment: 1 },
      },
      select: userSelect,
    });
    await tx.auditLog.create({
      data: {
        actorId: update.actorId,
        entity: "USER",
        entityId: update.userId,
        action: update.action,
        details: { mustChangePassword: update.mustChangePassword },
      },
      select: { id: true },
    });
    return user;
  });
}
