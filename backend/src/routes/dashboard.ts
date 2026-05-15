import { Router } from "express";
import {
  getStats,
  getCriteria,
  getErrors,
  getObjections,
  getWinLoss,
  getCallsTrend,
  getSpeechRatio,
  getSummary,
  getCategoryStats,
  getSalesStats,
  getSalesTrend,
  getManagerDurations,
  getOverview,
} from "../controllers/dashboard.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();

router.use(authMiddleware);

router.get("/stats", asyncHandler(getStats));
router.get("/criteria", asyncHandler(getCriteria));
router.get("/errors", asyncHandler(getErrors));
router.get("/objections", asyncHandler(getObjections));
router.get("/win-loss", asyncHandler(getWinLoss));
router.get("/calls-trend", asyncHandler(getCallsTrend));
router.get("/speech-ratio", asyncHandler(getSpeechRatio));
router.get("/manager-durations", asyncHandler(getManagerDurations));
router.get("/summary", asyncHandler(getSummary));
router.get("/category-stats", asyncHandler(getCategoryStats));
router.get("/sales-stats", asyncHandler(getSalesStats));
router.get("/sales-trend", asyncHandler(getSalesTrend));
// EDIT-001 + EDIT-003 — Dashboard 2-darajali tuzilma + Sotuv tsikli
router.get("/overview", asyncHandler(getOverview));

export default router;
