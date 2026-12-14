import type { Request, Response } from "express";
import { getCurrentUser } from "../../middleware/require-auth";
import { payBill, voidBillPayment } from "./utility-bills.payment.service";
import { changeBillAmount, enterElectricityBill, getBill, getBills, updatePalliBidyut } from "./utility-bills.service";
import {
  billIdParamsSchema,
  changeBillAmountBodySchema,
  enterElectricityBodySchema,
  listBillsQuerySchema,
  palliBidyutBodySchema,
  payBillBodySchema,
  voidBillPaymentBodySchema,
} from "./utility-bills.validation";

export async function getBillList(req: Request, res: Response) {
  res.json(await getBills(listBillsQuerySchema.parse(req.query)));
}

export async function getBillById(req: Request, res: Response) {
  const { id } = billIdParamsSchema.parse(req.params);
  res.json(await getBill(id));
}

export async function postElectricityBill(req: Request, res: Response) {
  const bill = await enterElectricityBill(getCurrentUser(res).id, enterElectricityBodySchema.parse(req.body));
  res.status(201).json(bill);
}

export async function patchBillAmount(req: Request, res: Response) {
  const { id } = billIdParamsSchema.parse(req.params);
  res.json(await changeBillAmount(getCurrentUser(res).id, id, changeBillAmountBodySchema.parse(req.body)));
}

export async function postBillPayment(req: Request, res: Response) {
  const { id } = billIdParamsSchema.parse(req.params);
  res.json(await payBill(getCurrentUser(res).id, id, payBillBodySchema.parse(req.body)));
}

export async function postVoidBillPayment(req: Request, res: Response) {
  const { id } = billIdParamsSchema.parse(req.params);
  res.json(await voidBillPayment(getCurrentUser(res).id, id, voidBillPaymentBodySchema.parse(req.body)));
}

export async function patchPalliBidyut(req: Request, res: Response) {
  const { id } = billIdParamsSchema.parse(req.params);
  res.json(await updatePalliBidyut(getCurrentUser(res).id, id, palliBidyutBodySchema.parse(req.body)));
}
