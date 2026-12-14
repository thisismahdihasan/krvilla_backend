import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { LOGIN_COOKIE_NAME } from "../../middleware/require-auth";

export const errorResponseSchema = z
  .object({ error: z.string().meta({ example: "Something went wrong" }) })
  .meta({ id: "ErrorResponse" });

const errorDescriptions = {
  400: "The request has wrong or missing fields",
  401: "Not logged in, or wrong login details",
  403: "Logged in, but not allowed: wrong role, or the password must be changed first",
  404: "Not found",
  409: "This already exists, or it cannot be changed now",
  429: "Too many attempts",
  502: "Telegram did not accept the request",
  503: "Not set up yet: a setting is missing on the server",
} as const;

type ErrorStatus = keyof typeof errorDescriptions;

// Builds the error entries of a Swagger "responses" block, for example errorResponses(401, 403)
export function errorResponses(...statuses: ErrorStatus[]) {
  return Object.fromEntries(
    statuses.map((status) => [
      status,
      {
        description: errorDescriptions[status],
        content: { "application/json": { schema: errorResponseSchema } },
      },
    ]),
  );
}

// Endpoints that need a login list this in their "security" field
export const loggedIn = [{ cookieAuth: [] }];

export function registerCommonDocs(registry: OpenAPIRegistry) {
  registry.registerComponent("securitySchemes", "cookieAuth", {
    type: "apiKey",
    in: "cookie",
    name: LOGIN_COOKIE_NAME,
  });
}
