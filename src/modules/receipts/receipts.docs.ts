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
      "so the link can be sent to the tenant. Each payment's receiptPath gives this link. Every receipt has a stamp, decided as of " +
      "that payment: \"পরিশোধিত\" / \"PAID\" when the month was fully paid, \"আংশিক\" / \"PARTIAL\" when money was still due, " +
      "\"বাতিল\" / \"CANCELLED\" when the payment was voided. At most 30 receipts (PDFs and pictures together) per minute per visitor.",
    request: { params: receiptParamsSchema, query: receiptQuerySchema },
    responses: {
      200: {
        description: "The receipt as a PDF file",
        content: { "application/pdf": { schema: { type: "string", format: "binary" } } },
      },
      ...errorResponses(400, 404, 429),
    },
  });

  registry.registerPath({
    tags: ["Receipts"],
    method: "get",
    path: "/api/v1/receipts/{token}/png",
    summary:
      "The same receipt as a PNG picture, for the receipt page on the website (Android phones cannot show a PDF inside a page). " +
      "Same token, same lang choice and same stamp as the PDF; it is drawn from the PDF, so both look " +
      "the same. About 1050 × 1490 pixels. Needs no login. Shares the limit of 30 receipts per minute per visitor with the PDF.",
    request: { params: receiptParamsSchema, query: receiptQuerySchema },
    responses: {
      200: {
        description: "The receipt as a PNG picture",
        content: { "image/png": { schema: { type: "string", format: "binary" } } },
      },
      ...errorResponses(400, 404, 429),
    },
  });
}
