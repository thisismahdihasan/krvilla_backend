import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import type { z } from "zod";
import { errorResponses, loggedIn } from "../docs/docs.common";
import {
  adjustAdvanceBodySchema,
  adjustAdvanceResultSchema,
  advanceSchema,
  fixAdvanceBodySchema,
  forfeitAdvanceBodySchema,
  recordAdvanceBodySchema,
  refundAdvanceBodySchema,
  tenancyAdvanceParamsSchema,
} from "./advances.validation";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });

const basePath = "/api/v1/tenancies/{tenancyId}/advance";

export function registerAdvancesDocs(registry: OpenAPIRegistry) {
  const common = { tags: ["Advance"], security: loggedIn, request: { params: tenancyAdvanceParamsSchema } };

  registry.registerPath({
    ...common,
    method: "get",
    path: basePath,
    summary: "A tenant's advance, or null when none is recorded",
    responses: {
      200: { description: "The advance, or null", content: json(advanceSchema.nullable()) },
      ...errorResponses(401, 403, 404),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: basePath,
    summary:
      "Record the advance a main tenant paid. One per tenant, only for an ACTIVE main tenant " +
      "(a sublet tenant pays the main tenant). Written to the audit log.",
    request: { ...common.request, body: { content: json(recordAdvanceBodySchema) } },
    responses: {
      201: { description: "The advance", content: json(advanceSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "patch",
    path: basePath,
    summary:
      "Fix a typing mistake in the advance, with a reason. Only while it is HELD. " +
      "The old and new values are written to the audit log.",
    request: { ...common.request, body: { content: json(fixAdvanceBodySchema) } },
    responses: {
      200: { description: "The fixed advance", content: json(advanceSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: `${basePath}/adjust`,
    summary:
      "The \"Adjust from advance\" button. The advance pays the month's rent as one payment " +
      "(source ADVANCE_ADJUSTMENT) with its own receipt, never more than what is left of the month. " +
      "If the advance is bigger, the leftover is given back (refund amount and day saved); keeping part of it needs a note. " +
      "If it is smaller, the tenant still owes the rest. The advance becomes ADJUSTED. " +
      "To undo, void the adjustment payment: the advance goes back to HELD and its refund record is cleared. " +
      "Written to the audit log.",
    request: { ...common.request, body: { content: json(adjustAdvanceBodySchema) } },
    responses: {
      201: { description: "The advance, the new payment and the month", content: json(adjustAdvanceResultSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: `${basePath}/forfeit`,
    summary:
      "The tenant left without notice, so the advance is kept. It becomes FORFEITED with the reason. " +
      "Only a HELD advance. Written to the audit log.",
    request: { ...common.request, body: { content: json(forfeitAdvanceBodySchema) } },
    responses: {
      200: { description: "The forfeited advance", content: json(advanceSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: `${basePath}/refund`,
    summary:
      "The \"Refund advance\" button: the tenant paid the last month's rent as usual, so the advance is given back. " +
      "The whole advance unless a smaller refundAmount is sent, and keeping part of it needs a note. " +
      "It becomes REFUNDED with the refund amount and day. No rent payment or receipt is made. " +
      "The income report shows it as a refund, not as rent. Only a HELD advance. Written to the audit log.",
    request: { ...common.request, body: { content: json(refundAdvanceBodySchema) } },
    responses: {
      200: { description: "The refunded advance", content: json(advanceSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });
}
