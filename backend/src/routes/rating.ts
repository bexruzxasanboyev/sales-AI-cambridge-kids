import { Router } from "express";
import {
  getRating,
  getSalesLeaderboard,
  getSalesPlanMode,
  setSalesPlanMode,
  setManagerSalesPlan,
} from "../controllers/rating.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();

router.use(authMiddleware);

router.get("/", asyncHandler(getRating));

// Sotuv leaderboard (Reyting → Sotuv tab)
router.get("/sales", asyncHandler(getSalesLeaderboard));
router.get("/sales-mode", asyncHandler(getSalesPlanMode));
router.put("/sales-mode", asyncHandler(setSalesPlanMode));
router.put("/sales-plan/:managerId", asyncHandler(setManagerSalesPlan));

export default router;
