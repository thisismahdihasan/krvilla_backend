import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { errorResponses, loggedIn } from "../docs/docs.common";
import { changePasswordBodySchema, currentUserSchema, loginBodySchema } from "./auth.validation";

export function registerAuthDocs(registry: OpenAPIRegistry) {
  registry.registerPath({
    method: "post",
    path: "/api/v1/auth/login",
    tags: ["Auth"],
    summary: "Log in as an admin. Sets the login cookie.",
    description:
      "If mustChangePassword is true in the answer, the super admin chose this password. " +
      "Only /auth/me, /auth/logout and /auth/change-password work until the user chooses their own.",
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

  registry.registerPath({
    method: "post",
    path: "/api/v1/auth/change-password",
    tags: ["Auth"],
    summary: "Change your own password",
    description:
      "Needs the current password. The new one must be different. " +
      "Every other phone and browser where this user is logged in is logged out; this one stays logged in with a fresh cookie. " +
      "Written to the audit log, and the owner gets a Telegram note. After 5 wrong tries in 15 minutes, it answers 429.",
    security: loggedIn,
    request: { body: { content: { "application/json": { schema: changePasswordBodySchema } } } },
    responses: {
      200: { description: "Changed. The logged-in admin.", content: { "application/json": { schema: currentUserSchema } } },
      ...errorResponses(400, 401, 403, 429),
    },
  });
}
