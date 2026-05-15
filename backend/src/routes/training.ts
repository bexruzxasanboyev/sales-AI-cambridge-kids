import { Router } from "express";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";
import {
  listSessions,
  getSession,
  createSession,
  updateSession,
  completeSession,
  deleteSession,
  trainingStats,
} from "../controllers/training.controller";

const router = Router();

router.use(authMiddleware);

// Stats — admin/ROP
router.get("/stats", asyncHandler(trainingStats));

// CRUD
router.get("/sessions", asyncHandler(listSessions));
router.get("/sessions/:id", asyncHandler(getSession));
router.post("/sessions", asyncHandler(createSession));
router.patch("/sessions/:id", asyncHandler(updateSession));
router.post("/sessions/:id/complete", asyncHandler(completeSession));
router.delete("/sessions/:id", asyncHandler(deleteSession));

export default router;
