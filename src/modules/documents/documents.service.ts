import { randomUUID } from "node:crypto";
import { ConflictError, NotFoundError } from "../../lib/app-error";
import { LINK_LIFETIME_SECONDS } from "../../lib/file-storage";
import { isUniqueViolation } from "../../lib/prisma-errors";
import { fileStorage } from "../../lib/r2";
import { prepareFile } from "./documents.file";
import {
  deleteDocumentWithAudit,
  findStoredDocument,
  findTenancy,
  listDocuments,
  logDocumentAccess,
  saveDocumentWithAudit,
} from "./documents.repository";
import { buildDownloadFileName, buildStorageKey, cleanOriginalFileName } from "./documents.rules";
import type { UploadableDocumentType } from "./documents.validation";

export type UploadedFile = {
  bytes: Buffer;
  originalName: string;
};

type NewFile = Parameters<typeof saveDocumentWithAudit>[1];

export async function getDocuments(tenancyId: string) {
  await assertTenancyExists(tenancyId);
  return listDocuments(tenancyId);
}

// Order matters: the file goes to storage first, then the database points to it.
// So the database never points to a file that is not there.
export async function uploadDocument(
  actorId: string,
  tenancyId: string,
  type: UploadableDocumentType,
  file: UploadedFile,
) {
  await assertTenancyExists(tenancyId);
  const prepared = await prepareFile(type, file.bytes);
  const storageKey = buildStorageKey(tenancyId, type, prepared.extension, randomUUID());

  await fileStorage.saveFile(storageKey, prepared.bytes, prepared.contentType);
  const saved = await saveRecordOrRemoveFile(actorId, {
    tenancyId,
    type,
    storageKey,
    originalFileName: cleanOriginalFileName(file.originalName),
  });

  if (saved.oldStorageKey) {
    await removeFileQuietly(saved.oldStorageKey);
  }
  return { document: saved.document, replaced: saved.oldStorageKey !== null };
}

export async function deleteDocument(actorId: string, tenancyId: string, type: UploadableDocumentType) {
  const document = await findDocumentOrThrow(tenancyId, type);
  await deleteDocumentWithAudit(actorId, document.id, { tenancyId, type });
  await removeFileQuietly(document.storageKey);
}

// A 5-minute link that opens the file (VIEW) or saves it with a clear name (DOWNLOAD).
// Every link is written to the audit log with the admin who asked for it.
export async function getFileLink(
  actorId: string,
  tenancyId: string,
  type: UploadableDocumentType,
  purpose: "VIEW" | "DOWNLOAD",
) {
  const document = await findDocumentOrThrow(tenancyId, type);
  const fileName = buildDownloadFileName({
    flatCode: document.tenancy.flat.code,
    nameEn: document.tenancy.nameEn,
    type,
    storageKey: document.storageKey,
  });

  const url =
    purpose === "VIEW"
      ? await fileStorage.createViewLink(document.storageKey)
      : await fileStorage.createDownloadLink(document.storageKey, fileName);

  await logDocumentAccess(actorId, document.id, purpose === "VIEW" ? "VIEWED" : "DOWNLOADED", { tenancyId, type });
  return { url, fileName, expiresAt: new Date(Date.now() + LINK_LIFETIME_SECONDS * 1000) };
}

async function assertTenancyExists(tenancyId: string) {
  if (!(await findTenancy(tenancyId))) {
    throw new NotFoundError("Tenant not found");
  }
}

async function findDocumentOrThrow(tenancyId: string, type: UploadableDocumentType) {
  const document = await findStoredDocument(tenancyId, type);
  if (!document) {
    throw new NotFoundError("Document not found");
  }
  return document;
}

// If the database refuses the new row, the file just saved must not stay in storage either
async function saveRecordOrRemoveFile(actorId: string, file: NewFile) {
  try {
    return await saveDocumentWithAudit(actorId, file);
  } catch (error) {
    await removeFileQuietly(file.storageKey);
    // Two admins uploading the same first document at the same moment: the database lets only one in
    if (isUniqueViolation(error)) {
      throw new ConflictError("This document was just uploaded by someone else. Try again.");
    }
    throw error;
  }
}

// A file left behind in storage only wastes a little space, so a failed delete must not fail the request
async function removeFileQuietly(storageKey: string) {
  try {
    await fileStorage.deleteFile(storageKey);
  } catch (error) {
    console.error(`Could not delete ${storageKey} from file storage`, error);
  }
}
