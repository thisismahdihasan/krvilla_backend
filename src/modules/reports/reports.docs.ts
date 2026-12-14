import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { errorResponses, loggedIn } from "../docs/docs.common";
import { incomeReportQuerySchema, incomeReportSchema } from "./reports.validation";

export function registerReportsDocs(registry: OpenAPIRegistry) {
  registry.registerPath({
    tags: ["Reports"],
    security: loggedIn,
    method: "get",
    path: "/api/v1/reports/income",
    summary:
      "Money that came in, month by month: rent by cash, bKash and Nagad, and new advances. " +
      "Rent paid from an advance is shown on its own and not counted again. Refunds are money out. " +
      "Advance money we keep (forfeited, or not given back) is shown on its own line (advanceKept) " +
      "and listed per tenant with the note (keptAdvances). " +
      "Utility bills paid are shown on their own line (billsCollected), not in totalReceived. " +
      "Voided payments are left out. At most 24 months; a year up to this month by default.",
    request: { query: incomeReportQuerySchema },
    responses: {
      200: { description: "The report", content: { "application/json": { schema: incomeReportSchema } } },
      ...errorResponses(400, 401, 403),
    },
  });
}
