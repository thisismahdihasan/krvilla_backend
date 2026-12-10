import { Router } from "express";
import rateLimit from "express-rate-limit";
import { requireAuth } from "../../middleware/require-auth";
import { getMe, postLogin, postLogout } from "./auth.controller";

export const authRouter = Router();

// Stops someone from trying thousands of passwords: 10 tries per 15 minutes per visitor
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Try again in 15 minutes." },
});

authRouter.post("/login", loginLimiter, postLogin);
authRouter.post("/logout", postLogout);
authRouter.get("/me", requireAuth, getMe);
