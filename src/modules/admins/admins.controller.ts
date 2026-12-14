import type { Request, Response } from "express";
import { getCurrentUser } from "../../middleware/require-auth";
import { addAdmin, getAdmins, setAdminStatus, setTemporaryPassword } from "./admins.service";
import {
  adminIdParamsSchema,
  createAdminBodySchema,
  temporaryPasswordBodySchema,
  updateAdminStatusBodySchema,
} from "./admins.validation";

export async function getAdminList(_req: Request, res: Response) {
  res.json(await getAdmins());
}

export async function postAdmin(req: Request, res: Response) {
  const admin = await addAdmin(getCurrentUser(res).id, createAdminBodySchema.parse(req.body));
  res.status(201).json(admin);
}

export async function patchAdminStatus(req: Request, res: Response) {
  const { id } = adminIdParamsSchema.parse(req.params);
  const admin = await setAdminStatus(getCurrentUser(res).id, id, updateAdminStatusBodySchema.parse(req.body));
  res.json(admin);
}

export async function postTemporaryPassword(req: Request, res: Response) {
  const { id } = adminIdParamsSchema.parse(req.params);
  const admin = await setTemporaryPassword(getCurrentUser(res), id, temporaryPasswordBodySchema.parse(req.body));
  res.json(admin);
}
