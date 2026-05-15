import { Router } from "express";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";
import {
  getJourney,
  searchLeads,
  reassignLead,
} from "../controllers/leads.controller";

const router = Router();

router.use(authMiddleware);

// GET /api/leads/search?phone=...  — find leads
router.get("/search", asyncHandler(searchLeads));

// GET /api/leads/:leadId/journey — full timeline + AI summary
router.get("/:leadId/journey", asyncHandler(getJourney));

// EDIT-032 — POST /api/leads/:leadId/reassign — qo'lda re-assign (admin/ROP)
router.post("/:leadId/reassign", asyncHandler(reassignLead));

export default router;
