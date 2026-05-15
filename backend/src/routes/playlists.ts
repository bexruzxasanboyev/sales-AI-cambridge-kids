import { Router } from "express";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";
import {
  getDefinitions,
  getPlaylistItems,
  getWeeklyDefinitions,
  getWeeklyPlaylists,
  getWeeklyPlaylistAudios,
  regenerateWeeklyPlaylists,
} from "../controllers/playlists.controller";

const router = Router();

router.use(authMiddleware);

// Real-time playlist (B3-6, mavjud)
router.get("/", asyncHandler(getDefinitions));

// EDIT-033 — Haftalik snapshot playlist'lar
// IMPORTANT: weekly routes /:key dan oldin kelishi kerak (Express route order)
router.get("/weekly/definitions", asyncHandler(getWeeklyDefinitions));
router.get("/weekly", asyncHandler(getWeeklyPlaylists));
router.get("/weekly/:id/audios", asyncHandler(getWeeklyPlaylistAudios));
router.post("/weekly/regenerate", asyncHandler(regenerateWeeklyPlaylists));

// Real-time playlist items (key bo'yicha) — har doim oxirida
router.get("/:key", asyncHandler(getPlaylistItems));

export default router;
