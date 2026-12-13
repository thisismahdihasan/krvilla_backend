import type { DocumentType } from "../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";

// The storage key is never part of a response, so it is not in this select
const documentSelect = {
  id: true,
  type: true,
  originalFileName: true,
  createdAt: true,
  updatedAt: true,
} as const;

type NewFile = {
  tenancyId: string;
  type: DocumentType;
  storageKey: string;
  originalFileName: string;
};

type AuditDetails = { tenancyId: string; type: DocumentType };

export function findTenancy(tenancyId: string) {
  return prisma.tenancy.findUnique({ where: { id: tenancyId }, select: { id: true } });
}

export function listDocuments(tenancyId: string) {
  return prisma.document.findMany({ where: { tenancyId }, select: documentSelect, orderBy: { type: "asc" } });
}

// With the storage key and the details needed for a clear download file name
export function findStoredDocument(tenancyId: string, type: DocumentType) {
  return prisma.document.findFirst({
    where: { tenancyId, type },
    select: {
      id: true,
      storageKey: true,
      tenancy: { select: { nameEn: true, flat: { select: { code: true } } } },
    },
  });
}

// Adds the document, or points the existing one at the new file, together with its audit row.
// Returns the old storage key so the service can remove the old file from storage.
export function saveDocumentWithAudit(actorId: string, file: NewFile) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.document.findFirst({
      where: { tenancyId: file.tenancyId, type: file.type },
      select: { id: true, storageKey: true },
    });

    const document = existing
      ? await tx.document.update({
          where: { id: existing.id },
          data: { storageKey: file.storageKey, originalFileName: file.originalFileName },
          select: documentSelect,
        })
      : await tx.document.create({ data: file, select: documentSelect });

    await tx.auditLog.create({
      data: {
        actorId,
        entity: "DOCUMENT",
        entityId: document.id,
        action: existing ? "REPLACED" : "CREATED",
        details: { tenancyId: file.tenancyId, type: file.type },
      },
      select: { id: true },
    });

    return { document, oldStorageKey: existing?.storageKey ?? null };
  });
}

export function deleteDocumentWithAudit(actorId: string, documentId: string, details: AuditDetails) {
  return prisma.$transaction(async (tx) => {
    await tx.document.delete({ where: { id: documentId }, select: { id: true } });
    await tx.auditLog.create({
      data: { actorId, entity: "DOCUMENT", entityId: documentId, action: "DELETED", details },
      select: { id: true },
    });
  });
}

// Records which admin opened or saved a file, and when
export function logDocumentAccess(
  actorId: string,
  documentId: string,
  action: "VIEWED" | "DOWNLOADED",
  details: AuditDetails,
) {
  return prisma.auditLog.create({
    data: { actorId, entity: "DOCUMENT", entityId: documentId, action, details },
    select: { id: true },
  });
}
