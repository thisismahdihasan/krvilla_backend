import { OpenAPIRegistry, OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi";
import { registerHealthDocs } from "../health/health.docs";

export function buildOpenApiDocument() {
  const registry = new OpenAPIRegistry();

  // Every module with endpoints adds one line here
  registerHealthDocs(registry);

  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: "3.1.0",
    info: { title: "KR Villa API", version: "0.1.0" },
  });
}
