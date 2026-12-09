export function getHealthStatus() {
  return {
    status: "ok" as const,
    uptimeSeconds: Math.round(process.uptime()),
  };
}
