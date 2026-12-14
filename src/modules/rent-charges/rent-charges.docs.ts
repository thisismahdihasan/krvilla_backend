import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { errorResponses, loggedIn } from "../docs/docs.common";
import {
  changeAmountBodySchema,
  chargeIdParamsSchema,
  generateChargesBodySchema,
  generateChargesResultSchema,
  listChargesQuerySchema,
  rentChargeDetailSchema,
  rentChargeSummarySchema,
} from "./rent-charges.validation";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });

export function registerRentChargesDocs(registry: OpenAPIRegistry) {
  const common = { tags: ["Rent"], security: loggedIn };

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/rent-charges/generate",
    summary:
      "The \"generate this month's rent\" button. Makes one charge per ACTIVE main tenant for the month, " +
      "with the tenant's current rent and their wifi and waste bills from their fixed fees. The rent is due on the " +
      "last day to pay from the reminder settings (8 at first); if this month's rent was already made, the same last " +
      "day is kept, so everyone in a month has one day. " +
      "Pressing it again only adds the charges and bills that are still missing.",
    request: { body: { content: json(generateChargesBodySchema) } },
    responses: {
      200: { description: "The month's charges", content: json(generateChargesResultSchema) },
      ...errorResponses(400, 401, 403, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/rent-charges",
    summary: "List rent charges, newest month first, then by flat. Filter by month, tenant or status.",
    request: { query: listChargesQuerySchema },
    responses: {
      200: { description: "The charges", content: json(z.array(rentChargeSummarySchema)) },
      ...errorResponses(400, 401, 403),
    },
  });

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/rent-charges/{id}",
    summary: "One month's rent with every payment, voided ones included",
    request: { params: chargeIdParamsSchema },
    responses: {
      200: { description: "The charge", content: json(rentChargeDetailSchema) },
      ...errorResponses(401, 403, 404),
    },
  });

  registry.registerPath({
    ...common,
    method: "patch",
    path: "/api/v1/rent-charges/{id}/amount",
    summary:
      "Change one month's amount with a reason (for example half rent for a mid-month move-in). " +
      "It cannot go below what was already paid. Written to the audit log.",
    request: { params: chargeIdParamsSchema, body: { content: json(changeAmountBodySchema) } },
    responses: {
      200: { description: "The updated charge", content: json(rentChargeDetailSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });
}
