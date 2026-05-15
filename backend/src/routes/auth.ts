import { Router } from "express";
import {
  login,
  me,
  twoFactorLoginVerify,
  setupTwoFactor,
  verifyTwoFactor,
  disableTwoFactor,
  twoFactorStatus,
} from "../controllers/auth.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();

router.post("/login", asyncHandler(login));
router.get("/me", authMiddleware, asyncHandler(me));

// EDIT-042 — 2-Factor Authentication endpoints
// `/login-verify` — pending login tokenni TOTP/backup code bilan tasdiqlash (auth talab qilinmaydi)
router.post("/2fa/login-verify", asyncHandler(twoFactorLoginVerify));

// Quyidagilar profil tomonidan chaqiriladi — auth talab qilinadi
router.get("/2fa/status", authMiddleware, asyncHandler(twoFactorStatus));
router.post("/2fa/setup", authMiddleware, asyncHandler(setupTwoFactor));
router.post("/2fa/verify", authMiddleware, asyncHandler(verifyTwoFactor));
router.post("/2fa/disable", authMiddleware, asyncHandler(disableTwoFactor));

export default router;
