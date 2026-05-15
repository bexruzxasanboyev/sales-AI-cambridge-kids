// EDIT-039 — Geo / Office Region routes.
import { Router } from "express";
import {
  listOffices,
  createOffice,
  updateOffice,
  removeOffice,
  getLeadGeoSuggestion,
  getRegionsList,
  getRegionStats,
} from "../controllers/geo.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();
router.use(authMiddleware);

// O'zbekiston viloyatlari ro'yxati (frontend dropdown uchun)
router.get("/uzbekistan-regions", asyncHandler(getRegionsList));

// Kompaniya ofis viloyatlari CRUD
router.get("/regions", asyncHandler(listOffices));
router.post("/regions", asyncHandler(createOffice));
router.put("/regions/:id", asyncHandler(updateOffice));
router.delete("/regions/:id", asyncHandler(removeOffice));

// Mijozlar viloyat statistikasi
router.get("/stats", asyncHandler(getRegionStats));

// Lead uchun geo-based tavsiya
router.get("/leads/:leadId/suggestion", asyncHandler(getLeadGeoSuggestion));

export default router;
