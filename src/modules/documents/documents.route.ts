import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import { uploadOneFile } from "../../middleware/upload-file";
import {
  getDocumentDownloadLink,
  getDocumentList,
  getDocumentViewLink,
  putDocument,
  removeDocument,
} from "./documents.controller";

// Mounted at /tenancies/:tenancyId/documents. mergeParams lets these routes read :tenancyId.
export const documentsRouter = Router({ mergeParams: true });

documentsRouter.use(requireAuth, requireRole("SUPER_ADMIN", "ADMIN"));

documentsRouter.get("/", getDocumentList);
documentsRouter.put("/:type", uploadOneFile, putDocument);
documentsRouter.get("/:type/view", getDocumentViewLink);
documentsRouter.get("/:type/download", getDocumentDownloadLink);
documentsRouter.delete("/:type", removeDocument);
