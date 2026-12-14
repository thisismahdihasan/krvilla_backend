import { Router } from "express";
import rateLimit from "express-rate-limit";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import { getWhatsappRedirect, postSetup, postTelegramUpdate, postTick } from "./telegram.controller";

// Connecting the bot to Telegram, from Swagger
export const telegramRouter = Router();

telegramRouter.post("/setup", requireAuth, requireRole("SUPER_ADMIN"), postSetup);

// Called by machines, not by the website: Telegram, the hourly GitHub Action, and the WhatsApp buttons.
// They send no Origin header, so app.ts mounts these before the trusted-origin check.
// Each checks its own secret instead of a login.
export const hooksRouter = Router();

const hookLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Try again in a minute." },
});

hooksRouter.use(hookLimiter);
hooksRouter.post("/telegram", postTelegramUpdate);
hooksRouter.post("/tick", postTick);
hooksRouter.get("/whatsapp", getWhatsappRedirect);
