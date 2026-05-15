import { Router } from "express";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";
import {
  searchHandler,
  audioSearchHandler,
} from "../controllers/search.controller";

const router = Router();

router.use(authMiddleware);

// EDIT-029 / EDIT-030 — Audio Search (telefon + tabiiy til kalit so'z).
// MUHIM: `/audio` `/` dan oldin keladi — boshqacha bo'lsa `/` shu marshrutni
// "tumadan" ushlab oladi (Express order-sensitive).
router.get("/audio", asyncHandler(audioSearchHandler));

router.get("/", asyncHandler(searchHandler));
router.post("/", asyncHandler(searchHandler));

export default router;
