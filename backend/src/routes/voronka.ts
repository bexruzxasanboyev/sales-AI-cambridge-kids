import { Router } from "express";
import {
  getAll,
  getDetail,
  getCriteria,
  getErrors,
  getAudio,
  toggleArchive,
  getBySource,
  getDropoffStages,
} from "../controllers/voronka.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();

router.use(authMiddleware);

router.get("/", asyncHandler(getAll));
// EDIT-025 — Manba bo'yicha aggregate (Zapravkasi, Instagram, Webinar, ...)
router.get("/by-source", asyncHandler(getBySource));
router.put("/:name/archive", asyncHandler(toggleArchive));
router.get("/:name", asyncHandler(getDetail));
router.get("/:name/criteria", asyncHandler(getCriteria));
router.get("/:name/errors", asyncHandler(getErrors));
router.get("/:name/audio", asyncHandler(getAudio));
// EDIT-028 — Etap-by-etap yo'qotish statistikasi
router.get("/:name/dropoff", asyncHandler(getDropoffStages));

export default router;
