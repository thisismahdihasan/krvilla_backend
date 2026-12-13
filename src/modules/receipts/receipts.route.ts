import { Router } from "express";
import rateLimit from "express-rate-limit";
import { getReceipt } from "./receipts.controller";

export const receiptsRouter = Router();

// Anyone with the link can open a receipt, without logging in. The long random token in the link is the key.
// The limit stops someone from guessing tokens, and from making the server build PDFs all day: 30 per minute per visitor.
const receiptLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many receipts opened. Try again in a minute." },
});

receiptsRouter.get("/:token", receiptLimiter, getReceipt);
