import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../lib/app-error";
import { readUserIdFromToken } from "../lib/jwt";
import { getUserForRequest } from "../modules/auth/auth.service";
import type { CurrentUser } from "../modules/auth/auth.validation";

export const LOGIN_COOKIE_NAME = "krvilla_token";

// Reads the login cookie and puts the logged-in user on res.locals.user
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token: unknown = req.cookies?.[LOGIN_COOKIE_NAME];
  if (typeof token !== "string") {
    throw new UnauthorizedError();
  }
  res.locals.user = await getUserForRequest(readUserIdFromToken(token));
  next();
}

// Controllers call this to know who is logged in
export function getCurrentUser(res: Response): CurrentUser {
  const user = res.locals.user as CurrentUser | undefined;
  if (!user) {
    throw new UnauthorizedError();
  }
  return user;
}
