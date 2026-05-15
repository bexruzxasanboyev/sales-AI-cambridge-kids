import { Router } from "express";
import {
  listClients,
  getClientDetail,
  getClientFilters,
  getClientInsights,
  getClientAiNarrative,
} from "../controllers/clients.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();
router.use(authMiddleware);

router.get("/filters", asyncHandler(getClientFilters));
router.get("/insights/ai", asyncHandler(getClientAiNarrative));
router.get("/insights", asyncHandler(getClientInsights));
router.get("/", asyncHandler(listClients));
router.get("/:id", asyncHandler(getClientDetail));

export default router;
