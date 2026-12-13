import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import {
  deleteTenancy,
  getTenancyById,
  getTenancyList,
  patchTenancy,
  postLeaveTenancy,
  postTenancy,
  postUndoLeaveTenancy,
} from "./tenancies.controller";

export const tenanciesRouter = Router();

tenanciesRouter.use(requireAuth, requireRole("SUPER_ADMIN", "ADMIN"));

tenanciesRouter.get("/", getTenancyList);
tenanciesRouter.post("/", postTenancy);
tenanciesRouter.get("/:id", getTenancyById);
tenanciesRouter.patch("/:id", patchTenancy);
tenanciesRouter.post("/:id/leave", postLeaveTenancy);
// Undoing "Mark as left" pressed by mistake is for the SUPER_ADMIN only
tenanciesRouter.post("/:id/undo-leave", requireRole("SUPER_ADMIN"), postUndoLeaveTenancy);
// Deleting a tenant added by mistake is for the SUPER_ADMIN only
tenanciesRouter.delete("/:id", requireRole("SUPER_ADMIN"), deleteTenancy);
