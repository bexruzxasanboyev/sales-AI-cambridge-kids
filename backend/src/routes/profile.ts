import { Router } from "express";
import {
  getProfile,
  updateProfile,
  updateNotifications,
  connectTelegram,
  disconnectTelegram,
  updateExcludedPipelines,
  changePassword,
  uploadMiddleware,
  uploadDocument,
  listDocuments,
  deleteDocument,
  uploadYoutube,
  videoUploadMiddleware,
  uploadVideo,
  getDocumentDetail,
  regenerateDocumentReport,
} from "../controllers/profile.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();

router.use(authMiddleware);

router.get("/", asyncHandler(getProfile));
router.put("/", asyncHandler(updateProfile));
router.put("/notifications", asyncHandler(updateNotifications));
router.post("/telegram/connect", asyncHandler(connectTelegram));
router.delete("/telegram/disconnect", asyncHandler(disconnectTelegram));
router.put("/excluded-pipelines", asyncHandler(updateExcludedPipelines));
router.put("/password", asyncHandler(changePassword));

router.post(
  "/documents",
  (req, res, next) =>
    uploadMiddleware(req, res, (err) => {
      if (err) return res.status(400).json({ ok: false, message: (err as Error).message });
      next();
    }),
  asyncHandler(uploadDocument)
);
router.get("/documents", asyncHandler(listDocuments));
router.get("/documents/:id", asyncHandler(getDocumentDetail));
router.post("/documents/:id/regenerate-report", asyncHandler(regenerateDocumentReport));
router.delete("/documents/:id", asyncHandler(deleteDocument));

router.post("/documents/youtube", asyncHandler(uploadYoutube));
router.post(
  "/documents/video",
  (req, res, next) =>
    videoUploadMiddleware(req, res, (err) => {
      if (err) return res.status(400).json({ ok: false, message: (err as Error).message });
      next();
    }),
  asyncHandler(uploadVideo)
);

export default router;
