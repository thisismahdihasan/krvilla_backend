import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { errorResponses, loggedIn } from "../docs/docs.common";
import {
  adminIdParamsSchema,
  adminSchema,
  createAdminBodySchema,
  temporaryPasswordBodySchema,
  updateAdminStatusBodySchema,
} from "./admins.validation";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });

export function registerAdminsDocs(registry: OpenAPIRegistry) {
  const common = { tags: ["Admins (super admin only)"], security: loggedIn };

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/admins",
    summary: "List all admins",
    responses: { 200: { description: "The admins", content: json(z.array(adminSchema)) }, ...errorResponses(401, 403) },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/admins",
    summary: "Add an admin. The super admin chooses the first password; the admin must change it at their first login.",
    request: { body: { content: json(createAdminBodySchema) } },
    responses: {
      201: { description: "The new admin", content: json(adminSchema) },
      ...errorResponses(400, 401, 403, 409),
    },
  });

  registry.registerPath({
    ...common,
    method: "patch",
    path: "/api/v1/admins/{id}/status",
    summary: "Disable an admin or switch them back on",
    request: { params: adminIdParamsSchema, body: { content: json(updateAdminStatusBodySchema) } },
    responses: {
      200: { description: "The updated admin", content: json(adminSchema) },
      ...errorResponses(400, 401, 403, 404),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/admins/{id}/temporary-password",
    summary: "Give an admin who forgot their password a temporary one",
    description:
      "The admin is logged out on every phone and browser and must choose their own password at the next login. " +
      "Written to the audit log, and the owner gets a Telegram note. Only for ADMIN users; " +
      'the super admin resets their own password with the "Reset super admin password" GitHub workflow.',
    request: { params: adminIdParamsSchema, body: { content: json(temporaryPasswordBodySchema) } },
    responses: {
      200: { description: "The admin, with mustChangePassword true", content: json(adminSchema) },
      ...errorResponses(400, 401, 403, 404),
    },
  });
}
