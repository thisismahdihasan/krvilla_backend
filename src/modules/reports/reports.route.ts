import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import { getIncome } from "./reports.controller";

export const reportsRouter = Router();

reportsRouter.use(requireAuth, requireRole("SUPER_ADMIN", "ADMIN"));

reportsRouter.get("/income", getIncome);
