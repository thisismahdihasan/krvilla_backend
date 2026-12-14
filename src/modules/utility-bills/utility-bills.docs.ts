import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { errorResponses, loggedIn } from "../docs/docs.common";
import {
  billDetailSchema,
  billIdParamsSchema,
  billSummarySchema,
  changeBillAmountBodySchema,
  enterElectricityBodySchema,
  listBillsQuerySchema,
  palliBidyutBodySchema,
  payBillBodySchema,
  voidBillPaymentBodySchema,
} from "./utility-bills.validation";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });

export function registerUtilityBillsDocs(registry: OpenAPIRegistry) {
  const common = { tags: ["Utility bills"], security: loggedIn };

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/utility-bills",
    summary:
      "List electricity, wifi and waste bills, newest month first, then by flat. Filter by month, tenant, type or status. " +
      "Wifi and waste bills are made by POST /api/v1/rent-charges/generate.",
    request: { query: listBillsQuerySchema },
    responses: {
      200: { description: "The bills", content: json(z.array(billSummarySchema)) },
      ...errorResponses(400, 401, 403),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/utility-bills/electricity",
    summary:
      "Enter a month's postpaid electricity bill for a main tenant, with the amount and Palli Bidyut's last date " +
      "from the paper bill. The tenant's last day (a few days earlier, see /reminders/settings) is in palliBidyut. " +
      "One per tenant and month. Refused for a prepaid meter, a sublet tenant, a future month, " +
      "or a month the tenant did not live here. A tenant who has left can still get their last month's bill.",
    request: { body: { content: json(enterElectricityBodySchema) } },
    responses: {
      201: { description: "The new bill", content: json(billDetailSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/utility-bills/{id}",
    summary: "One bill with every payment, voided ones included",
    request: { params: billIdParamsSchema },
    responses: {
      200: { description: "The bill", content: json(billDetailSchema) },
      ...errorResponses(401, 403, 404),
    },
  });

  registry.registerPath({
    ...common,
    method: "patch",
    path: "/api/v1/utility-bills/{id}/amount",
    summary:
      "Change a bill's amount with a reason, only while it is unpaid. 0 cancels a bill entered by mistake; " +
      "bills are never deleted. Written to the audit log.",
    request: { params: billIdParamsSchema, body: { content: json(changeBillAmountBodySchema) } },
    responses: {
      200: { description: "The updated bill", content: json(billDetailSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "patch",
    path: "/api/v1/utility-bills/{id}/palli-bidyut",
    summary:
      "Electricity only. Fix Palli Bidyut's last date typed from the paper bill, or set the day we paid " +
      "Palli Bidyut ourselves (the same as \"জমা দিয়েছি\" in Telegram, which stops the bot's reminder). " +
      "paidOn null takes a wrong mark back. Written to the audit log.",
    request: { params: billIdParamsSchema, body: { content: json(palliBidyutBodySchema) } },
    responses: {
      200: { description: "The updated bill", content: json(billDetailSchema) },
      ...errorResponses(400, 401, 403, 404),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/utility-bills/{id}/pay",
    summary:
      "Mark a bill paid, always for its whole amount (no part payments), with cash, bKash or Nagad. " +
      "No receipt is made for bills. Refused when already paid or 0 taka (409). Written to the audit log.",
    request: { params: billIdParamsSchema, body: { content: json(payBillBodySchema) } },
    responses: {
      200: { description: "The bill after the payment", content: json(billDetailSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/utility-bills/payments/{id}/void",
    summary:
      "Void a wrong \"paid\" mark with a reason. The id is the payment's id (from the bill's payments list). " +
      "It is never deleted: it stays in the bill's history, no longer counts, and the bill is unpaid again. " +
      "Written to the audit log.",
    request: { params: billIdParamsSchema, body: { content: json(voidBillPaymentBodySchema) } },
    responses: {
      200: { description: "The bill after the void", content: json(billDetailSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });
}
