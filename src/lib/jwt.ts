import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { UnauthorizedError } from "./app-error";

export const LOGIN_LIFETIME_HOURS = 24;

export type LoginToken = {
  userId: string;
  // The user's tokenVersion when the token was made. A password change raises the version in the database,
  // and every token with an older version stops working.
  tokenVersion: number;
};

// The token only says who the user is. Role and status are read fresh from the database on every request,
// so disabling an admin takes effect at once.
export function signLoginToken(userId: string, tokenVersion: number): string {
  return jwt.sign({ ver: tokenVersion }, env.JWT_SECRET, { subject: userId, expiresIn: `${LOGIN_LIFETIME_HOURS}h` });
}

export function readLoginToken(token: string): LoginToken {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (typeof payload === "string" || !payload.sub) {
      throw new UnauthorizedError();
    }
    // Tokens made before versions existed have no "ver". They count as version 0, the starting value.
    const tokenVersion: unknown = payload.ver ?? 0;
    if (typeof tokenVersion !== "number") {
      throw new UnauthorizedError();
    }
    return { userId: payload.sub, tokenVersion };
  } catch {
    throw new UnauthorizedError();
  }
}
