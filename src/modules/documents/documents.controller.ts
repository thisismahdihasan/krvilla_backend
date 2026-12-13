import type { Request, Response } from "express";
import { BadRequestError } from "../../lib/app-error";
import { getCurrentUser } from "../../middleware/require-auth";
import { deleteDocument, getDocuments, getFileLink, uploadDocument } from "./documents.service";
import { documentParamsSchema, tenancyDocumentsParamsSchema } from "./documents.validation";

export async function getDocumentList(req: Request, res: Response) {
  const { tenancyId } = tenancyDocumentsParamsSchema.parse(req.params);
  res.json(await getDocuments(tenancyId));
}

export async function putDocument(req: Request, res: Response) {
  const { tenancyId, type } = documentParamsSchema.parse(req.params);
  if (!req.file) {
    throw new BadRequestError("Choose a file to upload, in the form field named file");
  }
  const result = await uploadDocument(getCurrentUser(res).id, tenancyId, type, {
    bytes: req.file.buffer,
    originalName: req.file.originalname,
  });
  res.status(result.replaced ? 200 : 201).json(result.document);
}

export async function getDocumentViewLink(req: Request, res: Response) {
  const { tenancyId, type } = documentParamsSchema.parse(req.params);
  res.json(await getFileLink(getCurrentUser(res).id, tenancyId, type, "VIEW"));
}

export async function getDocumentDownloadLink(req: Request, res: Response) {
  const { tenancyId, type } = documentParamsSchema.parse(req.params);
  res.json(await getFileLink(getCurrentUser(res).id, tenancyId, type, "DOWNLOAD"));
}

export async function removeDocument(req: Request, res: Response) {
  const { tenancyId, type } = documentParamsSchema.parse(req.params);
  await deleteDocument(getCurrentUser(res).id, tenancyId, type);
  res.status(204).end();
}
