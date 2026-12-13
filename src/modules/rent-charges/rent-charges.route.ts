import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import { getChargeById, getChargeList, patchChargeAmount, postGenerateCharges } from "./rent-charges.controller";

export const rentChargesRouter = Router();

rentChargesRouter.use(requireAuth, requireRole("SUPER_ADMIN", "ADMIN"));

rentChargesRouter.get("/", getChargeList);
rentChargesRouter.post("/generate", postGenerateCharges);
rentChargesRouter.get("/:id", getChargeById);
rentChargesRouter.patch("/:id/amount", patchChargeAmount);
