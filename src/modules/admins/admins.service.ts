import { ConflictError, NotFoundError } from "../../lib/app-error";
import { hashPassword } from "../../lib/password";
import { tellOwnerQuietly } from "../auth/auth.notice";
import { temporaryPasswordNotice } from "../auth/auth.notice-text";
import { savePasswordWithAudit } from "../auth/auth.repository";
import type { CurrentUser } from "../auth/auth.validation";
import {
  createAdminWithAudit,
  emailIsTaken,
  findAdmin,
  listAdmins,
  updateAdminStatusWithAudit,
} from "./admins.repository";
import type { CreateAdminBody, TemporaryPasswordBody, UpdateAdminStatusBody } from "./admins.validation";

export function getAdmins() {
  return listAdmins();
}

export async function addAdmin(actorId: string, body: CreateAdminBody) {
  if (await emailIsTaken(body.email)) {
    throw new ConflictError("This email is already used");
  }
  const passwordHash = await hashPassword(body.password);
  return createAdminWithAudit(actorId, { name: body.name, email: body.email, passwordHash });
}

// Only ADMIN users can be changed here. The super admin cannot be disabled by anyone.
export async function setAdminStatus(actorId: string, id: string, body: UpdateAdminStatusBody) {
  const admin = await findAdmin(id);
  if (!admin) {
    throw new NotFoundError("Admin not found");
  }
  if (admin.status === body.status) {
    return admin;
  }
  return updateAdminStatusWithAudit(actorId, id, admin.status, body.status);
}

// For an admin who forgot their password. The super admin gives them a temporary one:
// the admin is logged out everywhere and must choose their own password at the next login.
// Only ADMIN users: the super admin uses the "Reset super admin password" workflow instead.
export async function setTemporaryPassword(superAdmin: CurrentUser, id: string, body: TemporaryPasswordBody) {
  const admin = await findAdmin(id);
  if (!admin) {
    throw new NotFoundError("Admin not found");
  }
  await savePasswordWithAudit({
    userId: id,
    passwordHash: await hashPassword(body.temporaryPassword),
    mustChangePassword: true,
    actorId: superAdmin.id,
    action: "PASSWORD_RESET",
  });
  await tellOwnerQuietly(temporaryPasswordNotice(superAdmin, { name: admin.name, role: "ADMIN" }));
  return { ...admin, mustChangePassword: true };
}
