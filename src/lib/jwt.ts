import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { UnauthorizedError } from "./app-error";

export const LOGIN_LIFETIME_HOURS = 24;

// The token only says who the user is. Role and status are read fresh from the database on every request,
// so disabling an admin takes effect at once.
export function signLoginToken(userId: string): string {
  return jwt.sign({}, env.JWT_SECRET, { subject: userId, expiresIn: `${LOGIN_LIFETIME_HOURS}h` });
}

export function readUserIdFromToken(token: string): string {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (typeof payload === "string" || !payload.sub) {
      throw new UnauthorizedError();
    }
    return payload.sub;
  } catch {
    throw new UnauthorizedError();
  }
}
