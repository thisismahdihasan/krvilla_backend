import { BadRequestError, NotFoundError, UnauthorizedError } from "../../lib/app-error";
import { signLoginToken } from "../../lib/jwt";
import { hashPassword, isPasswordCorrect } from "../../lib/password";
import { tellOwnerQuietly } from "./auth.notice";
import { passwordChangedNotice } from "./auth.notice-text";
import { findPasswordHash, findUserById, findUserForLogin, savePasswordWithAudit } from "./auth.repository";
import type { ChangePasswordBody, CurrentUser, LoginBody } from "./auth.validation";

// Used when the email is unknown, so the answer takes the same time as for a real user
const dummyHashPromise = hashPassword("not-a-real-password");

type StoredUser = { id: string; email: string; name: string; role: string; status: string; mustChangePassword: boolean };

// Only approved admins count as logged in. Tenants cannot log in in version 1.
function toCurrentUser(user: StoredUser): CurrentUser | null {
  if (user.status !== "APPROVED") return null;
  if (user.role !== "SUPER_ADMIN" && user.role !== "ADMIN") return null;
  return { id: user.id, email: user.email, name: user.name, role: user.role, mustChangePassword: user.mustChangePassword };
}

export async function login(body: LoginBody): Promise<{ token: string; user: CurrentUser }> {
  const user = await findUserForLogin(body.email);
  const passwordIsCorrect = await isPasswordCorrect(body.password, user?.passwordHash ?? (await dummyHashPromise));
  const currentUser = user ? toCurrentUser(user) : null;

  // One answer for every failure, so nobody can find out which emails exist
  if (!user || !passwordIsCorrect || !currentUser) {
    throw new UnauthorizedError("Wrong email or password");
  }
  return { token: signLoginToken(user.id, user.tokenVersion), user: currentUser };
}

// Called on every protected request. Returns the user only while they are still an approved admin
// and the token was made after their last password change.
export async function getUserForRequest(userId: string, tokenVersion: number): Promise<CurrentUser> {
  const user = await findUserById(userId);
  const currentUser = user && user.tokenVersion === tokenVersion ? toCurrentUser(user) : null;
  if (!currentUser) {
    throw new UnauthorizedError();
  }
  return currentUser;
}

// Changes the logged-in user's own password. Every other login of this user stops working.
// Returns a fresh token, so the phone or browser that made the change stays logged in.
export async function changeOwnPassword(
  user: CurrentUser,
  body: ChangePasswordBody,
): Promise<{ token: string; user: CurrentUser }> {
  const stored = await findPasswordHash(user.id);
  if (!stored) {
    throw new NotFoundError("User not found");
  }
  if (!(await isPasswordCorrect(body.currentPassword, stored.passwordHash))) {
    // 400, not 401: the user is still logged in, only the typed password is wrong
    throw new BadRequestError("The current password is wrong");
  }

  const updated = await savePasswordWithAudit({
    userId: user.id,
    passwordHash: await hashPassword(body.newPassword),
    mustChangePassword: false,
    actorId: user.id,
    action: "PASSWORD_CHANGED",
  });
  await tellOwnerQuietly(passwordChangedNotice(user));

  const currentUser = toCurrentUser(updated);
  if (!currentUser) {
    throw new UnauthorizedError();
  }
  return { token: signLoginToken(updated.id, updated.tokenVersion), user: currentUser };
}
