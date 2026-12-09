import type { HealthResponse } from "./health.schema";

export function getHealthStatus(): HealthResponse {
  return {
    status: "ok",
    uptimeSeconds: Math.round(process.uptime()),
  };
}
