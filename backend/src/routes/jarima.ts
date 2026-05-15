import { Router } from "express";
import {
  getTodayJarimalar,
  getJarimalarByDate,
  getManagerJarimaHistory,
  getJarimaRules,
  setJarimaRules,
  markJarimaPaid,
  recomputeJarimalar,
  runJarimaCron,
} from "../controllers/jarima.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();

router.use(authMiddleware);

// O'qish — kompaniya scope (admin + ROP), menejer faqat o'zini ko'radi
router.get("/today", asyncHandler(getTodayJarimalar));
router.get("/by-date", asyncHandler(getJarimalarByDate));
router.get("/manager/:id", asyncHandler(getManagerJarimaHistory));

// Sozlash — admin only
router.get("/rules", asyncHandler(getJarimaRules));
router.put("/rules", asyncHandler(setJarimaRules));

// Boshqaruv — admin only
router.post("/mark-paid/:id", asyncHandler(markJarimaPaid));
router.post("/recompute", asyncHandler(recomputeJarimalar));
router.post("/run-cron", asyncHandler(runJarimaCron));

export default router;
