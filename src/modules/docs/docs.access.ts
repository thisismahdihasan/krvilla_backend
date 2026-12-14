import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../lib/app-error";
import { readLoginToken } from "../../lib/jwt";
import { LOGIN_COOKIE_NAME } from "../../middleware/require-auth";
import { getUserForRequest } from "../auth/auth.service";

// The API docs list every endpoint, so only a logged-in admin may open them.
// Anyone else is sent to the small login page instead of getting a JSON error.
export async function requireAdminPage(req: Request, res: Response, next: NextFunction) {
  if (await isLoggedInAdmin(req.cookies?.[LOGIN_COOKIE_NAME])) {
    next();
    return;
  }
  res.redirect(`${req.baseUrl}/login`);
}

async function isLoggedInAdmin(token: unknown): Promise<boolean> {
  if (typeof token !== "string") return false;
  try {
    // Only approved SUPER_ADMIN and ADMIN users get through getUserForRequest.
    // A user who must still change their password gets in too, because they change it here.
    const { userId, tokenVersion } = readLoginToken(token);
    await getUserForRequest(userId, tokenVersion);
    return true;
  } catch (error) {
    if (error instanceof UnauthorizedError) return false;
    throw error;
  }
}
