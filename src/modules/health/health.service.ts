import type { HealthResponse } from "./health.validation";

export function getHealthStatus(): HealthResponse {
  return {
    status: "ok",
    uptimeSeconds: Math.round(process.uptime()),
  };
}
