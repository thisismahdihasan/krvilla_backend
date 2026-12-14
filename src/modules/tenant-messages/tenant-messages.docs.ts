import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import type { z } from "zod";
import { errorResponses, loggedIn } from "../docs/docs.common";
import {
  billMessageParamsSchema,
  billMessageQuerySchema,
  billMessageSchema,
  monthlyMessageQuerySchema,
  monthlyMessageSchema,
  receiptMessageParamsSchema,
  receiptMessageQuerySchema,
  receiptMessageSchema,
} from "./tenant-messages.validation";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });

const nothingIsSent =
  "Nothing is sent and nothing is saved: the answer has the text (for the Imo \"Copy message\" button) " +
  "and a wa.me link that opens WhatsApp with the tenant's number and the text written in.";

export function registerTenantMessagesDocs(registry: OpenAPIRegistry) {
  const common = { tags: ["Tenant messages"], security: loggedIn };

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/messages/monthly",
    summary:
      "The monthly message for a main tenant: rent, waste and wifi still unpaid for the month, together with the total. " +
      "Paid items are left out; wifi only shows when the tenant has a wifi bill. withElectricity=true adds every unpaid " +
      "electricity bill of the tenant, each with its own month (the paper bill comes a month late, so December's bill " +
      "is entered in January as December). Laid out like a small bill: bold header, greeting, a divider and the total in bold. " +
      "Asks to pay by the month's last day (as its rent was made with, 8 at first), or to pay soon once it has passed. " +
      "stage=REMINDER and stage=OVERDUE give the reminder and the overdue message instead (the Telegram bot offers each " +
      "one on its day). " +
      `${nothingIsSent} In the tenant's language unless lang is given. 409 when nothing is left to pay or the month was not generated yet.`,
    request: { query: monthlyMessageQuerySchema },
    responses: {
      200: { description: "The message", content: json(monthlyMessageSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/messages/bills/{id}",
    summary:
      "A message for one unpaid utility bill, mostly the electricity bill once the paper bill arrives. " +
      "Same layout as the monthly message, with the bill as its only line. An electricity bill with Palli Bidyut's " +
      "last date asks to pay by the tenant's last day (never shows Palli Bidyut's date); stage=REMINDER gives the " +
      "reminder sent a few days before that day. " +
      `${nothingIsSent} In the tenant's language unless lang is given. 409 when the bill is paid or 0 taka.`,
    request: { params: billMessageParamsSchema, query: billMessageQuerySchema },
    responses: {
      200: { description: "The message", content: json(billMessageSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/messages/receipts/{id}",
    summary:
      "A message with a rent payment's amount and its receipt link (the id is the payment's id). " +
      "The receipt opens in the message's language. Without lang, the payment's receipt language is used. " +
      `${nothingIsSent} 409 for a voided payment.`,
    request: { params: receiptMessageParamsSchema, query: receiptMessageQuerySchema },
    responses: {
      200: { description: "The message", content: json(receiptMessageSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });
}
