import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { errorResponses } from "../docs/docs.common";
import { receiptParamsSchema, receiptQuerySchema } from "./receipts.validation";

export function registerReceiptsDocs(registry: OpenAPIRegistry) {
  registry.registerPath({
    tags: ["Receipts"],
    method: "get",
    path: "/api/v1/receipts/{token}",
    summary:
      "The receipt PDF of one payment, in Bangla or English. Needs no login: the long random token in the link is the key, " +
      "so the link can be sent to the tenant. Each payment's receiptPath gives this link. A voided payment's receipt is stamped " +
      "\"বাতিল\" / \"CANCELLED\". At most 30 receipts per minute per visitor.",
    request: { params: receiptParamsSchema, query: receiptQuerySchema },
    responses: {
      200: {
        description: "The receipt as a PDF file",
        content: { "application/pdf": { schema: { type: "string", format: "binary" } } },
      },
      ...errorResponses(400, 404, 429),
    },
  });
}
