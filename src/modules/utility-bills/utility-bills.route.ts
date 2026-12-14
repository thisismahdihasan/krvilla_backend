import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import {
  getBillById,
  getBillList,
  patchBillAmount,
  patchPalliBidyut,
  postBillPayment,
  postElectricityBill,
  postVoidBillPayment,
} from "./utility-bills.controller";

export const utilityBillsRouter = Router();

utilityBillsRouter.use(requireAuth, requireRole("SUPER_ADMIN", "ADMIN"));

utilityBillsRouter.get("/", getBillList);
utilityBillsRouter.post("/electricity", postElectricityBill);
// The id here is the bill payment's id, not the bill's
utilityBillsRouter.post("/payments/:id/void", postVoidBillPayment);
utilityBillsRouter.get("/:id", getBillById);
utilityBillsRouter.patch("/:id/amount", patchBillAmount);
utilityBillsRouter.patch("/:id/palli-bidyut", patchPalliBidyut);
utilityBillsRouter.post("/:id/pay", postBillPayment);
