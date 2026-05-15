/**
 * EDIT-028 — Followup Tasks routes.
 *
 * GET /api/followup-tasks  — ishlanayotgan lidlar uchun follow-up reja
 */

import { Router } from "express";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";
import { list } from "../controllers/followup.controller";

const router = Router();

router.use(authMiddleware);

router.get("/", asyncHandler(list));

export default router;
