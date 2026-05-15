import { Router } from "express";
import { getCostsOverview } from "../controllers/costs.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();

router.use(authMiddleware);

router.get("/overview", asyncHandler(getCostsOverview));

export default router;
