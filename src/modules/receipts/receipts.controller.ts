import type { Request, Response } from "express";
import { getReceiptPdf } from "./receipts.service";
import { receiptParamsSchema, receiptQuerySchema } from "./receipts.validation";

export async function getReceipt(req: Request, res: Response) {
  const { token } = receiptParamsSchema.parse(req.params);
  const { fileName, pdf } = await getReceiptPdf(token, receiptQuerySchema.parse(req.query));

  res
    .type("application/pdf")
    // "inline" opens the PDF in the phone's browser instead of only downloading it
    .set("Content-Disposition", `inline; filename="${fileName}"`)
    // The link is private: browsers and search engines must not keep or list it
    .set("Cache-Control", "no-store")
    .set("X-Robots-Tag", "noindex")
    .send(pdf);
}
