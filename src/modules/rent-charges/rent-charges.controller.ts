import type { Request, Response } from "express";
import { getCurrentUser } from "../../middleware/require-auth";
import { changeChargeAmount, generateMonthCharges, getCharge, getCharges } from "./rent-charges.service";
import {
  changeAmountBodySchema,
  chargeIdParamsSchema,
  generateChargesBodySchema,
  listChargesQuerySchema,
} from "./rent-charges.validation";

export async function postGenerateCharges(req: Request, res: Response) {
  const body = generateChargesBodySchema.parse(req.body ?? {});
  res.json(await generateMonthCharges(getCurrentUser(res).id, body));
}

export async function getChargeList(req: Request, res: Response) {
  res.json(await getCharges(listChargesQuerySchema.parse(req.query)));
}

export async function getChargeById(req: Request, res: Response) {
  const { id } = chargeIdParamsSchema.parse(req.params);
  res.json(await getCharge(id));
}

export async function patchChargeAmount(req: Request, res: Response) {
  const { id } = chargeIdParamsSchema.parse(req.params);
  res.json(await changeChargeAmount(getCurrentUser(res).id, id, changeAmountBodySchema.parse(req.body)));
}
