import { z } from "zod";

// The .meta() calls feed the Swagger docs (see health.docs.ts)
export const healthResponseSchema = z
  .object({
    status: z.literal("ok"),
    uptimeSeconds: z.number().int().meta({ description: "Seconds since the server started", example: 120 }),
  })
  .meta({ id: "HealthResponse" });

export type HealthResponse = z.infer<typeof healthResponseSchema>;
