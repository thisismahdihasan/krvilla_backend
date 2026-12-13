import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { errorResponses, loggedIn } from "../docs/docs.common";
import {
  createTenancyBodySchema,
  leaveTenancyBodySchema,
  undoLeaveTenancyBodySchema,
  listTenanciesQuerySchema,
  tenancyDetailSchema,
  tenancyIdParamsSchema,
  tenancySummarySchema,
  updateTenancyBodySchema,
} from "./tenancies.validation";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });

export function registerTenanciesDocs(registry: OpenAPIRegistry) {
  const common = { tags: ["Tenants"], security: loggedIn };

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/tenancies",
    summary: "List tenants, sorted by flat. Filter by flat and by ACTIVE or LEFT.",
    request: { query: listTenanciesQuerySchema },
    responses: {
      200: { description: "The tenants", content: json(z.array(tenancySummarySchema)) },
      ...errorResponses(400, 401, 403),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/tenancies",
    summary:
      "Add a tenant to a flat. A flat can have one ACTIVE main tenant. " +
      "For a sublet tenant, send mainTenancyId: the main tenant must be ACTIVE and in the same flat.",
    request: { body: { content: json(createTenancyBodySchema) } },
    responses: {
      201: { description: "The new tenant", content: json(tenancyDetailSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/tenancies/{id}",
    summary: "One tenant with every detail, the main tenant (for a sublet) and the sublet tenants",
    request: { params: tenancyIdParamsSchema },
    responses: {
      200: { description: "The tenant", content: json(tenancyDetailSchema) },
      ...errorResponses(401, 403, 404),
    },
  });

  registry.registerPath({
    ...common,
    method: "patch",
    path: "/api/v1/tenancies/{id}",
    summary:
      "Change a tenant's details, also the move-out day and the to-let sign. Clearing the move-out day " +
      "also sets toLetPosted to false. Every change is written to the audit log.",
    request: { params: tenancyIdParamsSchema, body: { content: json(updateTenancyBodySchema) } },
    responses: {
      200: { description: "The updated tenant", content: json(tenancyDetailSchema) },
      ...errorResponses(400, 401, 403, 404),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/tenancies/{id}/leave",
    summary:
      "The \"Mark as left\" button. The tenant becomes LEFT (a person who comes back later gets a new record). " +
      "Needs a move-out day that is not in the future. A main tenant's sublet tenants must leave first, " +
      "and a HELD advance must be adjusted, refunded or forfeited first. " +
      "After this the Generate button makes no more charges for them and the flat is free for a new main tenant. " +
      "Old charges, payments, the advance and documents stay. A mistake can be undone by the SUPER_ADMIN. " +
      "Written to the audit log.",
    request: { params: tenancyIdParamsSchema, body: { content: json(leaveTenancyBodySchema) } },
    responses: {
      200: { description: "The tenant, now LEFT", content: json(tenancyDetailSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/tenancies/{id}/undo-leave",
    summary:
      "SUPER_ADMIN only. Undo \"Mark as left\" pressed by mistake, with a reason. The tenant becomes ACTIVE again. " +
      "A main tenant comes back only if no other main tenant lives in the flat now. " +
      "A sublet tenant comes back only under an ACTIVE main tenant, so bring the main tenant back first. " +
      "The move-out day, the advance and money records stay as they are. Written to the audit log.",
    request: { params: tenancyIdParamsSchema, body: { content: json(undoLeaveTenancyBodySchema) } },
    responses: {
      200: { description: "The tenant, ACTIVE again", content: json(tenancyDetailSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "delete",
    path: "/api/v1/tenancies/{id}",
    summary:
      "SUPER_ADMIN only. Delete a tenant added by mistake, with their unpaid rent charges and their documents " +
      "(files in storage too). Refused (409) when money is linked to them: a rent payment (voided ones count too), " +
      "an advance or a utility bill. A main tenant's sublet tenants must be deleted first. " +
      "Written to the audit log.",
    request: { params: tenancyIdParamsSchema },
    responses: { 204: { description: "Deleted" }, ...errorResponses(401, 403, 404, 409) },
  });
}
