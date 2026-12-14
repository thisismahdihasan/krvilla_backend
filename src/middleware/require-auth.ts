import type { NextFunction, Request, Response } from "express";
import { ForbiddenError, UnauthorizedError } from "../lib/app-error";
import { readLoginToken } from "../lib/jwt";
import { getUserForRequest } from "../modules/auth/auth.service";
import type { CurrentUser } from "../modules/auth/auth.validation";

export const LOGIN_COOKIE_NAME = "krvilla_token";

async function loadUser(req: Request, res: Response): Promise<CurrentUser> {
  const token: unknown = req.cookies?.[LOGIN_COOKIE_NAME];
  if (typeof token !== "string") {
    throw new UnauthorizedError();
  }
  const { userId, tokenVersion } = readLoginToken(token);
  const user = await getUserForRequest(userId, tokenVersion);
  res.locals.user = user;
  return user;
}

// Reads the login cookie and puts the logged-in user on res.locals.user.
// A user whose password was chosen by the super admin must change it first, so they are stopped here.
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = await loadUser(req, res);
  if (user.mustChangePassword) {
    throw new ForbiddenError("Change your password first (POST /api/v1/auth/change-password)");
  }
  next();
}

// Like requireAuth, but also lets in a user who must still change their password.
// Only for the routes they need to do that: who am I, and change password.
export async function requireAuthBeforePasswordChange(req: Request, res: Response, next: NextFunction) {
  await loadUser(req, res);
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
