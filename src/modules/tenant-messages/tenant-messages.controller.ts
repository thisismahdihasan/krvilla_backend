import type { Request, Response } from "express";
import { getBillMessage, getMonthlyMessage, getReceiptMessage } from "./tenant-messages.service";
import {
  billMessageParamsSchema,
  billMessageQuerySchema,
  monthlyMessageQuerySchema,
  receiptMessageParamsSchema,
  receiptMessageQuerySchema,
} from "./tenant-messages.validation";

export async function getMonthly(req: Request, res: Response) {
  res.json(await getMonthlyMessage(monthlyMessageQuerySchema.parse(req.query)));
}

export async function getForBill(req: Request, res: Response) {
  const { id } = billMessageParamsSchema.parse(req.params);
  res.json(await getBillMessage(id, billMessageQuerySchema.parse(req.query)));
}

export async function getForReceipt(req: Request, res: Response) {
  const { id } = receiptMessageParamsSchema.parse(req.params);
  // This API's own address, for the receipt link. Behind the hosting proxy it is the public https address.
  const apiOrigin = `${req.protocol}://${req.host}`;
  res.json(await getReceiptMessage(id, receiptMessageQuerySchema.parse(req.query), apiOrigin));
}
