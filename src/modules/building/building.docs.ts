import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import type { z } from "zod";
import { errorResponses, loggedIn } from "../docs/docs.common";
import {
  buildingSchema,
  createFloorBodySchema,
  flatIdParamsSchema,
  flatSchema,
  floorIdParamsSchema,
  floorSchema,
  settingsSchema,
  updateFlatBodySchema,
  updateSettingsBodySchema,
} from "./building.validation";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });

export function registerBuildingDocs(registry: OpenAPIRegistry) {
  const common = { tags: ["Building"], security: loggedIn };

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/building",
    summary: "The whole building: the floor limit, every floor and its flats",
    responses: { 200: { description: "The building", content: json(buildingSchema) }, ...errorResponses(401, 403) },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/building/floors",
    summary: "Add a floor. Its flats A and B are created too (1A, 1B, ...).",
    request: { body: { content: json(createFloorBodySchema) } },
    responses: {
      201: { description: "The new floor with its flats", content: json(floorSchema) },
      ...errorResponses(400, 401, 403, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "delete",
    path: "/api/v1/building/floors/{id}",
    summary: "Delete a floor and its flats. Refused if any tenant ever lived there.",
    request: { params: floorIdParamsSchema },
    responses: { 204: { description: "Deleted" }, ...errorResponses(401, 403, 404, 409) },
  });

  registry.registerPath({
    ...common,
    method: "patch",
    path: "/api/v1/building/flats/{id}",
    summary:
      "Save the flat's postpaid electricity bill ID (Palli Bidyut bill account number), or clear it with null. " +
      "It shows on the flat's electricity bills so it can be copied into bKash. Two flats cannot share one (409).",
    request: { params: flatIdParamsSchema, body: { content: json(updateFlatBodySchema) } },
    responses: {
      200: { description: "The flat", content: json(flatSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "patch",
    path: "/api/v1/building/settings",
    summary: "Change the highest floor number allowed",
    request: { body: { content: json(updateSettingsBodySchema) } },
    responses: {
      200: { description: "The new limit", content: json(settingsSchema) },
      ...errorResponses(400, 401, 403),
    },
  });
}
