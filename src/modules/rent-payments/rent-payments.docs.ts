import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import type { z } from "zod";
import { errorResponses, loggedIn } from "../docs/docs.common";
import {
  paymentIdParamsSchema,
  recordPaymentBodySchema,
  recordPaymentResultSchema,
  voidPaymentBodySchema,
  voidPaymentResultSchema,
} from "./rent-payments.validation";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });

export function registerRentPaymentsDocs(registry: OpenAPIRegistry) {
  const common = { tags: ["Rent"], security: loggedIn };

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/rent-payments",
    summary:
      "Record money received for one month. Part payments are fine; paying more than what is left is refused (409). " +
      "Written to the audit log.",
    request: { body: { content: json(recordPaymentBodySchema) } },
    responses: {
      201: { description: "The payment and the month after it", content: json(recordPaymentResultSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/rent-payments/{id}/void",
    summary:
      "Void a wrong payment with a reason. It is never deleted: it stays in the month's history " +
      "but no longer counts. Voiding a payment made from the advance puts the advance back to HELD " +
      "and clears its refund record, so it can be adjusted again. Written to the audit log.",
    request: { params: paymentIdParamsSchema, body: { content: json(voidPaymentBodySchema) } },
    responses: {
      200: { description: "The month after the void", content: json(voidPaymentResultSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });
}
