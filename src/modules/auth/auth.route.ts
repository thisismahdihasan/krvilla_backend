import { Router } from "express";
import rateLimit from "express-rate-limit";
import { requireAuthBeforePasswordChange } from "../../middleware/require-auth";
import { getMe, postChangePassword, postLogin, postLogout } from "./auth.controller";

export const authRouter = Router();

// Stops someone from trying thousands of passwords: 10 tries per 15 minutes per visitor
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Try again in 15 minutes." },
});

// Someone holding a stolen login could try to guess the current password here.
// 5 failed tries per 15 minutes per visitor; a successful change is not counted.
const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many wrong tries. Try again in 15 minutes." },
});

authRouter.post("/login", loginLimiter, postLogin);
authRouter.post("/logout", postLogout);
// These two also work while the user must still change a password the super admin chose
authRouter.get("/me", requireAuthBeforePasswordChange, getMe);
authRouter.post("/change-password", changePasswordLimiter, requireAuthBeforePasswordChange, postChangePassword);
