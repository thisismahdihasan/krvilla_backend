import { UnauthorizedError } from "../../lib/app-error";
import { signLoginToken } from "../../lib/jwt";
import { hashPassword, isPasswordCorrect } from "../../lib/password";
import { findUserById, findUserForLogin } from "./auth.repository";
import type { CurrentUser, LoginBody } from "./auth.validation";

// Used when the email is unknown, so the answer takes the same time as for a real user
const dummyHashPromise = hashPassword("not-a-real-password");

function toCurrentUser(user: { id: string; email: string; name: string; role: string }): CurrentUser | null {
  // Tenants cannot log in in version 1
  if (user.role !== "SUPER_ADMIN" && user.role !== "ADMIN") return null;
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

export async function login(body: LoginBody): Promise<{ token: string; user: CurrentUser }> {
  const user = await findUserForLogin(body.email);
  const passwordIsCorrect = await isPasswordCorrect(body.password, user?.passwordHash ?? (await dummyHashPromise));
  const currentUser = user && user.status === "APPROVED" ? toCurrentUser(user) : null;

  // One answer for every failure, so nobody can find out which emails exist
  if (!user || !passwordIsCorrect || !currentUser) {
    throw new UnauthorizedError("Wrong email or password");
  }
  return { token: signLoginToken(user.id), user: currentUser };
}

// Called on every protected request. Returns the user only while they are still an approved admin.
export async function getUserForRequest(userId: string): Promise<CurrentUser> {
  const user = await findUserById(userId);
  const currentUser = user && user.status === "APPROVED" ? toCurrentUser(user) : null;
  if (!currentUser) {
    throw new UnauthorizedError();
  }
  return currentUser;
}
