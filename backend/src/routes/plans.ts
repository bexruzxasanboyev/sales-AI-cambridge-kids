import { Router } from "express";
import {
  getSalesPlans,
  saveSalesPlans,
  getPlanFact,
  getTalkTarget,
  saveTalkTarget,
  getManagerTalkStats,
  getSchedule,
  getAllSchedules,
  updateScheduleDay,
} from "../controllers/plans.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();
router.use(authMiddleware);

// Sotuv planlari
router.get("/sales-plans", asyncHandler(getSalesPlans));
router.put("/sales-plans", asyncHandler(saveSalesPlans));
router.get("/plan-fact", asyncHandler(getPlanFact));

// Manager talk target
router.get("/talk-target", asyncHandler(getTalkTarget));
router.put("/talk-target", asyncHandler(saveTalkTarget));
router.get("/talk-stats", asyncHandler(getManagerTalkStats));

// Manager schedule
router.get("/schedule", asyncHandler(getAllSchedules));
router.get("/schedule/:managerId", asyncHandler(getSchedule));
router.put("/schedule/:managerId", asyncHandler(updateScheduleDay));

export default router;
