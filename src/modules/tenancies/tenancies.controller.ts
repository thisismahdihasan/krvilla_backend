import type { Request, Response } from "express";
import { getCurrentUser } from "../../middleware/require-auth";
import { markTenancyLeft, undoMarkAsLeft } from "./tenancies.leave.service";
import { addTenancy, editTenancy, getTenancies, getTenancy, removeTenancy } from "./tenancies.service";
import {
  createTenancyBodySchema,
  leaveTenancyBodySchema,
  undoLeaveTenancyBodySchema,
  listTenanciesQuerySchema,
  tenancyIdParamsSchema,
  updateTenancyBodySchema,
} from "./tenancies.validation";

export async function getTenancyList(req: Request, res: Response) {
  res.json(await getTenancies(listTenanciesQuerySchema.parse(req.query)));
}

export async function getTenancyById(req: Request, res: Response) {
  const { id } = tenancyIdParamsSchema.parse(req.params);
  res.json(await getTenancy(id));
}

export async function postTenancy(req: Request, res: Response) {
  const tenancy = await addTenancy(getCurrentUser(res).id, createTenancyBodySchema.parse(req.body));
  res.status(201).json(tenancy);
}

export async function patchTenancy(req: Request, res: Response) {
  const { id } = tenancyIdParamsSchema.parse(req.params);
  const tenancy = await editTenancy(getCurrentUser(res).id, id, updateTenancyBodySchema.parse(req.body));
  res.json(tenancy);
}

export async function deleteTenancy(req: Request, res: Response) {
  const { id } = tenancyIdParamsSchema.parse(req.params);
  await removeTenancy(getCurrentUser(res).id, id);
  res.status(204).end();
}

export async function postLeaveTenancy(req: Request, res: Response) {
  const { id } = tenancyIdParamsSchema.parse(req.params);
  res.json(await markTenancyLeft(getCurrentUser(res).id, id, leaveTenancyBodySchema.parse(req.body ?? {})));
}

export async function postUndoLeaveTenancy(req: Request, res: Response) {
  const { id } = tenancyIdParamsSchema.parse(req.params);
  res.json(await undoMarkAsLeft(getCurrentUser(res).id, id, undoLeaveTenancyBodySchema.parse(req.body)));
}
