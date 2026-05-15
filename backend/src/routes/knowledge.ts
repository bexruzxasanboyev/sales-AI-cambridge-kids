import { Router } from "express";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";
import {
  getObjectionLibrary,
  refreshObjectionLibraryHandler,
  getTrackers,
  createTracker,
  deleteTracker,
  listArticles,
  getArticle,
  createArticle,
  updateArticle,
  deleteArticle,
  createArticleFromAudit,
} from "../controllers/knowledge.controller";

const router = Router();

router.use(authMiddleware);

// Objection library
router.get("/objections", asyncHandler(getObjectionLibrary));
router.post("/objections/refresh", asyncHandler(refreshObjectionLibraryHandler));

// Smart trackers
router.get("/trackers", asyncHandler(getTrackers));
router.post("/trackers", asyncHandler(createTracker));
router.delete("/trackers/:id", asyncHandler(deleteTracker));

// Articles (Knowledge Base — EDIT-037)
router.get("/articles", asyncHandler(listArticles));
router.post("/articles/from-audit", asyncHandler(createArticleFromAudit));
router.get("/articles/:id", asyncHandler(getArticle));
router.post("/articles", asyncHandler(createArticle));
router.patch("/articles/:id", asyncHandler(updateArticle));
router.delete("/articles/:id", asyncHandler(deleteArticle));

export default router;
