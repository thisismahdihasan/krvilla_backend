import type { Request, Response } from "express";
import { getReceiptPdf, getReceiptPng } from "./receipts.service";
import { receiptParamsSchema, receiptQuerySchema } from "./receipts.validation";

export async function getReceipt(req: Request, res: Response) {
  const { token } = receiptParamsSchema.parse(req.params);
  const { fileName, pdf } = await getReceiptPdf(token, receiptQuerySchema.parse(req.query));

  setPrivateFileHeaders(res, fileName);
  res.type("application/pdf").send(pdf);
}

export async function getReceiptImage(req: Request, res: Response) {
  const { token } = receiptParamsSchema.parse(req.params);
  const { fileName, png } = await getReceiptPng(token, receiptQuerySchema.parse(req.query));

  setPrivateFileHeaders(res, fileName);
  res
    // The receipt page on the website (another address than this API) shows the picture in an <img> tag.
    // Helmet blocks that by default, so this one file allows it. The secret token still guards it.
    .set("Cross-Origin-Resource-Policy", "cross-origin")
    .type("image/png")
    .send(png);
}

function setPrivateFileHeaders(res: Response, fileName: string) {
  res
    // "inline" opens the file in the phone's browser instead of only downloading it
    .set("Content-Disposition", `inline; filename="${fileName}"`)
    // The link is private, and a voided receipt changes: browsers must not keep a copy, search engines must not list it
    .set("Cache-Control", "no-store")
    .set("X-Robots-Tag", "noindex");
}
