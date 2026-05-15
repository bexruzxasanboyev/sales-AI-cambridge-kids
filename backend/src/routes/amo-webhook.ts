// AmoCRM webhook route (no auth — AmoCRM signature emas, faqat URL secret).
// AmoCRM webhook'i bu URL'ga POST yuboradi.
import { Router } from "express";
import { handleAmoWebhook } from "../controllers/amo-webhook.controller";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();

// AmoCRM ba'zan GET orqali tasdiqlash so'rovi yuboradi — 200 qaytaramiz.
router.get("/:companyId", (_req, res) => {
  res.json({ ok: true, message: "AmoCRM webhook receiver — POST kutilmoqda" });
});

router.post("/:companyId", asyncHandler(handleAmoWebhook));

export default router;
