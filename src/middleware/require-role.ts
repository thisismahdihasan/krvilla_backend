import type { NextFunction, Request, Response } from "express";
import { ForbiddenError } from "../lib/app-error";
import type { CurrentUser } from "../modules/auth/auth.validation";
import { getCurrentUser } from "./require-auth";

// Use after requireAuth. Lets only the listed roles through.
export function requireRole(...allowedRoles: CurrentUser["role"][]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (!allowedRoles.includes(getCurrentUser(res).role)) {
      throw new ForbiddenError();
    }
    next();
  };
}
