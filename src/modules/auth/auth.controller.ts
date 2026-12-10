import type { CookieOptions, Request, Response } from "express";
import { env } from "../../config/env";
import { LOGIN_LIFETIME_HOURS } from "../../lib/jwt";
import { getCurrentUser, LOGIN_COOKIE_NAME } from "../../middleware/require-auth";
import { login } from "./auth.service";
import { loginBodySchema } from "./auth.validation";

// httpOnly: JavaScript cannot read the cookie. Secure: sent over https only (not on localhost).
// SameSite lax: the website and the API share one parent domain, so the cookie still works.
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

export async function postLogin(req: Request, res: Response) {
  const { token, user } = await login(loginBodySchema.parse(req.body));
  res.cookie(LOGIN_COOKIE_NAME, token, { ...cookieOptions, maxAge: LOGIN_LIFETIME_HOURS * 60 * 60 * 1000 });
  res.json(user);
}

export function postLogout(_req: Request, res: Response) {
  res.clearCookie(LOGIN_COOKIE_NAME, cookieOptions);
  res.status(204).end();
}

export function getMe(_req: Request, res: Response) {
  res.json(getCurrentUser(res));
}
