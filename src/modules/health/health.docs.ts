import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { healthResponseSchema } from "./health.validation";

export function registerHealthDocs(registry: OpenAPIRegistry) {
  registry.registerPath({
    method: "get",
    path: "/api/v1/health",
    tags: ["Health"],
    summary: "Check that the server is running",
    responses: {
      200: {
        description: "The server is running",
        content: { "application/json": { schema: healthResponseSchema } },
      },
    },
  });
}
