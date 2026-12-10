import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { healthResponseSchema } from "./health.validation";

export function registerHealthDocs(registry: OpenAPIRegistry) {
  registry.registerPath({
    method: "get",
    path: "/api/v1/health",
    tags: ["Health"],
    summary: "Check that the server and the database are running",
    responses: {
      200: {
        description: "The server is running and the database answers",
        content: { "application/json": { schema: healthResponseSchema } },
      },
      503: {
        description: "The server is running but the database does not answer",
        content: { "application/json": { schema: healthResponseSchema } },
      },
    },
  });
}
