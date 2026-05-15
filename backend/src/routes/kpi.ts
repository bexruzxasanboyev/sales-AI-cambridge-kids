// EDIT-022/023/024 — KPI module routes.
import { Router } from "express";
import {
  getMyKpi,
  getManagerKpi,
  getCompanySummary,
  getRules,
  setRules,
  seedDefaultRules,
  getPlans,
  createPlan,
  updatePlan,
  deletePlan,
  getPlanProgressApi,
} from "../controllers/kpi.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();
router.use(authMiddleware);

// Sotuvchi/admin uchun KPI ko'rish
router.get("/my", asyncHandler(getMyKpi));
router.get("/manager/:id", asyncHandler(getManagerKpi));
router.get("/company-summary", asyncHandler(getCompanySummary));
router.get("/plan-progress", asyncHandler(getPlanProgressApi));

// Tier'lar (admin sozlaydi, sotuvchi o'qiy oladi)
router.get("/rules", asyncHandler(getRules));
router.put("/rules", asyncHandler(setRules));
router.post("/rules/seed-defaults", asyncHandler(seedDefaultRules));

// Plan'lar
router.get("/plans", asyncHandler(getPlans));
router.post("/plans", asyncHandler(createPlan));
router.put("/plans/:id", asyncHandler(updatePlan));
router.delete("/plans/:id", asyncHandler(deletePlan));

export default router;
