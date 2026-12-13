import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { errorResponses, loggedIn } from "../docs/docs.common";
import {
  documentParamsSchema,
  documentSchema,
  fileLinkSchema,
  tenancyDocumentsParamsSchema,
  uploadDocumentBodySchema,
} from "./documents.validation";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });

const basePath = "/api/v1/tenancies/{tenancyId}/documents";

export function registerDocumentsDocs(registry: OpenAPIRegistry) {
  const common = { tags: ["Tenant documents"], security: loggedIn };

  registry.registerPath({
    ...common,
    method: "get",
    path: basePath,
    summary: "List a tenant's documents (NID front and back, photo, agreement)",
    request: { params: tenancyDocumentsParamsSchema },
    responses: {
      200: { description: "The documents", content: json(z.array(documentSchema)) },
      ...errorResponses(401, 403, 404),
    },
  });

  registry.registerPath({
    ...common,
    method: "put",
    path: `${basePath}/{type}`,
    summary:
      "Upload a document, or replace the one of this type (the old file is deleted from storage). " +
      "Photos are saved as JPG: NID photos stay clear for printing, the tenant photo is made smaller. " +
      "Written to the audit log.",
    request: {
      params: documentParamsSchema,
      body: { content: { "multipart/form-data": { schema: uploadDocumentBodySchema } } },
    },
    responses: {
      200: { description: "Replaced the old file", content: json(documentSchema) },
      201: { description: "Uploaded the first file of this type", content: json(documentSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "get",
    path: `${basePath}/{type}/view`,
    summary: "A 5-minute link that opens the file in the browser. Written to the audit log.",
    request: { params: documentParamsSchema },
    responses: {
      200: { description: "The link", content: json(fileLinkSchema) },
      ...errorResponses(400, 401, 403, 404),
    },
  });

  registry.registerPath({
    ...common,
    method: "get",
    path: `${basePath}/{type}/download`,
    summary:
      "A 5-minute link that saves the file with a clear name, like 2A-abdul-karim-nid-front.jpg. " +
      "Written to the audit log.",
    request: { params: documentParamsSchema },
    responses: {
      200: { description: "The link", content: json(fileLinkSchema) },
      ...errorResponses(400, 401, 403, 404),
    },
  });

  registry.registerPath({
    ...common,
    method: "delete",
    path: `${basePath}/{type}`,
    summary: "Delete a document and its file in storage. Written to the audit log.",
    request: { params: documentParamsSchema },
    responses: {
      204: { description: "Deleted" },
      ...errorResponses(400, 401, 403, 404),
    },
  });
}
