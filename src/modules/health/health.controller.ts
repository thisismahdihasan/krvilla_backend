import type { Request, Response } from "express";
import { getHealthStatus } from "./health.service";

export async function getHealth(_req: Request, res: Response) {
  const health = await getHealthStatus();
  // 503 lets hosting and uptime monitors see that the app is up but cannot reach its database
  res.status(health.status === "ok" ? 200 : 503).json(health);
}
