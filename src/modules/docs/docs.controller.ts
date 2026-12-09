import type { Request, Response } from "express";
import { buildOpenApiDocument } from "./docs.service";

export function getOpenApiJson(_req: Request, res: Response) {
  res.json(buildOpenApiDocument());
}
