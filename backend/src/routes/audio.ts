import { Router } from "express";
import {
  upload_audio,
  getAll,
  getOne,
  getTranscription,
  updateTranscription,
  remove,
  chat,
  stream,
  analyzeOne,
  analyzeBulk,
  backfill,
  batchStart,
  batchProgress,
  batchStop,
  stopAnalysis,
  getProgress,
  overrideJudge,
} from "../controllers/audio.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";
import { upload } from "../middlewares/upload";
import { dailyLimitMiddleware } from "../middlewares/dailyLimit";

const router = Router();

router.use(authMiddleware);

router.get("/", asyncHandler(getAll));
router.get("/progress", asyncHandler(getProgress));
router.post(
  "/upload",
  dailyLimitMiddleware,
  upload.single("audio"),
  asyncHandler(upload_audio)
);
router.post("/analyze-bulk", asyncHandler(analyzeBulk));
router.post("/backfill", asyncHandler(backfill));
router.post("/batch-start", asyncHandler(batchStart));
router.get("/batch-progress", asyncHandler(batchProgress));
router.post("/batch-stop", asyncHandler(batchStop));
router.post("/stop-analysis", asyncHandler(stopAnalysis));
router.get("/:id", asyncHandler(getOne));
router.get("/:id/transcription", asyncHandler(getTranscription));
router.put("/:id/transcription", asyncHandler(updateTranscription));
router.get("/:id/stream", asyncHandler(stream));
router.post("/:id/analyze", asyncHandler(analyzeOne));
router.patch("/:id/judge-override", asyncHandler(overrideJudge));
router.delete("/:id", asyncHandler(remove));
router.post("/:id/chat", asyncHandler(chat));

export default router;
