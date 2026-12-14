import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import { getPreview, getSettings, patchSettings, postSendNow } from "./reminders.controller";

export const remindersRouter = Router();

remindersRouter.use(requireAuth, requireRole("SUPER_ADMIN", "ADMIN"));

remindersRouter.get("/settings", getSettings);
remindersRouter.patch("/settings", patchSettings);
remindersRouter.get("/preview", getPreview);
remindersRouter.post("/send-now", postSendNow);
