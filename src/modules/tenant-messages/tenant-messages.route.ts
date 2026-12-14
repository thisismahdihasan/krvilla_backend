import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import { getForBill, getForReceipt, getMonthly } from "./tenant-messages.controller";

export const tenantMessagesRouter = Router();

tenantMessagesRouter.use(requireAuth, requireRole("SUPER_ADMIN", "ADMIN"));

tenantMessagesRouter.get("/monthly", getMonthly);
tenantMessagesRouter.get("/bills/:id", getForBill);
tenantMessagesRouter.get("/receipts/:id", getForReceipt);
