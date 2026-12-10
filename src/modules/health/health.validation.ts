import { z } from "zod";

const databaseStatusSchema = z.enum(["connected", "unreachable"]);

// The .meta() calls feed the Swagger docs (see health.docs.ts)
export const healthResponseSchema = z
  .object({
    status: z.enum(["ok", "error"]).meta({ description: "ok only when the database also answers" }),
    database: databaseStatusSchema.meta({ description: "Result of a small test query on the database" }),
    uptimeSeconds: z.number().int().meta({ description: "Seconds since the server started", example: 120 }),
  })
  .meta({ id: "HealthResponse" });

export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type DatabaseStatus = z.infer<typeof databaseStatusSchema>;
