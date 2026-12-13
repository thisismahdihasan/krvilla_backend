import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import {
  getTenancyAdvance,
  patchAdvance,
  postAdjustAdvance,
  postAdvance,
  postForfeitAdvance,
  postRefundAdvance,
  postVoidForfeit,
  postVoidRefund,
} from "./advances.controller";

// Mounted at /tenancies/:tenancyId/advance. mergeParams lets these routes read :tenancyId.
export const advancesRouter = Router({ mergeParams: true });

advancesRouter.use(requireAuth, requireRole("SUPER_ADMIN", "ADMIN"));

advancesRouter.get("/", getTenancyAdvance);
advancesRouter.post("/", postAdvance);
advancesRouter.patch("/", patchAdvance);
advancesRouter.post("/adjust", postAdjustAdvance);
advancesRouter.post("/forfeit", postForfeitAdvance);
advancesRouter.post("/refund", postRefundAdvance);
// Voiding a wrong refund or forfeit is for the SUPER_ADMIN only
advancesRouter.post("/refund/void", requireRole("SUPER_ADMIN"), postVoidRefund);
advancesRouter.post("/forfeit/void", requireRole("SUPER_ADMIN"), postVoidForfeit);
