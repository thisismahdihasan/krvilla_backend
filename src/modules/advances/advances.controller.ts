import type { Request, Response } from "express";
import { getCurrentUser } from "../../middleware/require-auth";
import { refundAdvance, voidRefund } from "./advances.refund.service";
import { adjustAdvance, fixAdvance, forfeitAdvance, getAdvance, recordAdvance } from "./advances.service";
import {
  adjustAdvanceBodySchema,
  fixAdvanceBodySchema,
  forfeitAdvanceBodySchema,
  recordAdvanceBodySchema,
  refundAdvanceBodySchema,
  tenancyAdvanceParamsSchema,
  voidRefundBodySchema,
} from "./advances.validation";

export async function getTenancyAdvance(req: Request, res: Response) {
  const { tenancyId } = tenancyAdvanceParamsSchema.parse(req.params);
  res.json(await getAdvance(tenancyId));
}

export async function postAdvance(req: Request, res: Response) {
  const { tenancyId } = tenancyAdvanceParamsSchema.parse(req.params);
  const advance = await recordAdvance(getCurrentUser(res).id, tenancyId, recordAdvanceBodySchema.parse(req.body));
  res.status(201).json(advance);
}

export async function patchAdvance(req: Request, res: Response) {
  const { tenancyId } = tenancyAdvanceParamsSchema.parse(req.params);
  res.json(await fixAdvance(getCurrentUser(res).id, tenancyId, fixAdvanceBodySchema.parse(req.body)));
}

export async function postAdjustAdvance(req: Request, res: Response) {
  const { tenancyId } = tenancyAdvanceParamsSchema.parse(req.params);
  const result = await adjustAdvance(getCurrentUser(res).id, tenancyId, adjustAdvanceBodySchema.parse(req.body));
  res.status(201).json(result);
}

export async function postForfeitAdvance(req: Request, res: Response) {
  const { tenancyId } = tenancyAdvanceParamsSchema.parse(req.params);
  res.json(await forfeitAdvance(getCurrentUser(res).id, tenancyId, forfeitAdvanceBodySchema.parse(req.body)));
}

export async function postRefundAdvance(req: Request, res: Response) {
  const { tenancyId } = tenancyAdvanceParamsSchema.parse(req.params);
  res.json(await refundAdvance(getCurrentUser(res).id, tenancyId, refundAdvanceBodySchema.parse(req.body ?? {})));
}

export async function postVoidRefund(req: Request, res: Response) {
  const { tenancyId } = tenancyAdvanceParamsSchema.parse(req.params);
  res.json(await voidRefund(getCurrentUser(res).id, tenancyId, voidRefundBodySchema.parse(req.body)));
}
