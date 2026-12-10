import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { ForbiddenError } from "../lib/app-error";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const trustedOrigins = new Set([new URL(env.FRONTEND_URL).origin]);
if (env.NODE_ENV !== "production") {
  // The Swagger page (development only) lives on the API itself and needs to call it
  trustedOrigins.add(`http://localhost:${env.PORT}`);
}

// The login cookie is sent by the browser on its own, so another website could try to
// make a request in the admin's name. Every request that changes data must come from our own website.
export function requireTrustedOrigin(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const origin = req.get("origin") ?? refererOrigin(req.get("referer"));
  if (!origin || !trustedOrigins.has(origin)) {
    throw new ForbiddenError("Request not allowed from this website");
  }
  next();
}

function refererOrigin(referer: string | undefined): string | undefined {
  if (!referer) return undefined;
  try {
    return new URL(referer).origin;
  } catch {
    return undefined;
  }
}
