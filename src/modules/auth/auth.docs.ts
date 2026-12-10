import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { errorResponses, loggedIn } from "../docs/docs.common";
import { currentUserSchema, loginBodySchema } from "./auth.validation";

export function registerAuthDocs(registry: OpenAPIRegistry) {
  registry.registerPath({
    method: "post",
    path: "/api/v1/auth/login",
    tags: ["Auth"],
    summary: "Log in as an admin. Sets the login cookie.",
    request: { body: { content: { "application/json": { schema: loginBodySchema } } } },
    responses: {
      200: { description: "Logged in", content: { "application/json": { schema: currentUserSchema } } },
      ...errorResponses(400, 401, 403, 429),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/v1/auth/logout",
    tags: ["Auth"],
    summary: "Log out. Clears the login cookie.",
    responses: { 204: { description: "Logged out" }, ...errorResponses(403) },
  });

  registry.registerPath({
    method: "get",
    path: "/api/v1/auth/me",
    tags: ["Auth"],
    summary: "Who is logged in",
    security: loggedIn,
    responses: {
      200: { description: "The logged-in admin", content: { "application/json": { schema: currentUserSchema } } },
      ...errorResponses(401),
    },
  });
}
