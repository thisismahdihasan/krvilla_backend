import type { Request, Response } from "express";
import { getCurrentUser } from "../../middleware/require-auth";
import { recordPayment, voidPayment } from "./rent-payments.service";
import { paymentIdParamsSchema, recordPaymentBodySchema, voidPaymentBodySchema } from "./rent-payments.validation";

export async function postPayment(req: Request, res: Response) {
  const result = await recordPayment(getCurrentUser(res).id, recordPaymentBodySchema.parse(req.body));
  res.status(201).json(result);
}

export async function postVoidPayment(req: Request, res: Response) {
  const { id } = paymentIdParamsSchema.parse(req.params);
  res.json(await voidPayment(getCurrentUser(res).id, id, voidPaymentBodySchema.parse(req.body)));
}
