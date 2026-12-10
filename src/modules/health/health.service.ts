import { pingDatabase } from "./health.repository";
import type { DatabaseStatus, HealthResponse } from "./health.validation";

async function checkDatabase(): Promise<DatabaseStatus> {
  try {
    await pingDatabase();
    return "connected";
  } catch (error) {
    // Only the message is logged, never the whole error, so no connection details leak
    console.error("Database health check failed:", error instanceof Error ? error.message : "unknown error");
    return "unreachable";
  }
}

export async function getHealthStatus(): Promise<HealthResponse> {
  const database = await checkDatabase();

  return {
    status: database === "connected" ? "ok" : "error",
    database,
    uptimeSeconds: Math.round(process.uptime()),
  };
}
