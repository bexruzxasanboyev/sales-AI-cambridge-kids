// Public routelar — auth middlewareSIZ.
// Bu yerga faqat xavfsiz ulashilgan ma'lumotlarga access yoziladi.

import { Router } from "express";
import {
  getSharedAudio,
  getSharedTranscription,
  streamSharedAudio,
} from "../controllers/audio.controller";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();

router.get("/audio/:id", asyncHandler(getSharedAudio));
router.get("/audio/:id/transcription", asyncHandler(getSharedTranscription));
router.get("/audio/:id/stream", asyncHandler(streamSharedAudio));

export default router;
