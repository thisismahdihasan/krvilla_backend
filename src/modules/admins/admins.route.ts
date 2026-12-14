import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import { getAdminList, patchAdminStatus, postAdmin, postTemporaryPassword } from "./admins.controller";

export const adminsRouter = Router();

// Only the super admin manages admins
adminsRouter.use(requireAuth, requireRole("SUPER_ADMIN"));

adminsRouter.get("/", getAdminList);
adminsRouter.post("/", postAdmin);
adminsRouter.patch("/:id/status", patchAdminStatus);
adminsRouter.post("/:id/temporary-password", postTemporaryPassword);
