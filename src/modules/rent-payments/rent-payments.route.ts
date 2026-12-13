import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import { postPayment, postVoidPayment } from "./rent-payments.controller";

export const rentPaymentsRouter = Router();

rentPaymentsRouter.use(requireAuth, requireRole("SUPER_ADMIN", "ADMIN"));

rentPaymentsRouter.post("/", postPayment);
rentPaymentsRouter.post("/:id/void", postVoidPayment);
