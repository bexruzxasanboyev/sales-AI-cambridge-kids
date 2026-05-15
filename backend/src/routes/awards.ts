import { Router } from "express";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";
import {
  getAwardDefinitions,
  getWeeklyAwards,
  announceAwards,
} from "../controllers/awards.controller";

const router = Router();

router.use(authMiddleware);

router.get("/definitions", asyncHandler(getAwardDefinitions));
router.get("/", asyncHandler(getWeeklyAwards));
router.post("/announce", asyncHandler(announceAwards));

export default router;
