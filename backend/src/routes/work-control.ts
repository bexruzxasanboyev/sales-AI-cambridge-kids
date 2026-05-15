import { Router } from "express";
import {
  getToday,
  getManagerHistory,
  getAveragesEndpoint,
  manualCheckIn,
  manualCheckOut,
  updateSession,
  getSummary,
} from "../controllers/work-control.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();
router.use(authMiddleware);

// EDIT-010/011/013 — Kunlik kontrol (ish vaqti, call duration, vizual)
router.get("/today", asyncHandler(getToday));
router.get("/summary", asyncHandler(getSummary));
router.get("/averages", asyncHandler(getAveragesEndpoint));
router.get("/manager/:id", asyncHandler(getManagerHistory));

// Admin manuel kiritish
router.post("/check-in", asyncHandler(manualCheckIn));
router.post("/check-out", asyncHandler(manualCheckOut));
router.put("/session/:id", asyncHandler(updateSession));

export default router;
