import { ConflictError, NotFoundError } from "../../lib/app-error";
import { hashPassword } from "../../lib/password";
import {
  createAdminWithAudit,
  emailIsTaken,
  findAdmin,
  listAdmins,
  updateAdminStatusWithAudit,
} from "./admins.repository";
import type { CreateAdminBody, UpdateAdminStatusBody } from "./admins.validation";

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
