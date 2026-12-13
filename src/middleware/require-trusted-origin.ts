import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { ForbiddenError } from "../lib/app-error";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const frontendOrigin = new URL(env.FRONTEND_URL).origin;

// The login cookie is sent by the browser on its own, so another website could try to
// make a request in the admin's name. Every request that changes data must come from our own website,
// or from a page this API serves itself (the Swagger docs and their login page).
export function requireTrustedOrigin(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const origin = req.get("origin") ?? req.get("referer");
  if (!origin || !isTrustedOrigin(origin, req.get("host"))) {
    throw new ForbiddenError("Request not allowed from this website");
  }
  next();
}

// Compares only the host (name and port), so it works the same behind the hosting proxy
function isTrustedOrigin(address: string, apiHost: string | undefined): boolean {
  try {
    const url = new URL(address);
    return url.origin === frontendOrigin || url.host === apiHost;
  } catch {
    return false;
  }
}
