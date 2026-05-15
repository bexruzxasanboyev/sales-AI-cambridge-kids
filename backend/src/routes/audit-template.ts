// EDIT-021 — Audit Template CRUD routes.
// Admin-only: barcha endpoint requirePermission("admin", "*") bilan
// himoyalangan (company login har doim o'tadi).

import { Router } from "express";
import {
  list,
  getOne,
  create,
  update,
  remove,
  apply,
} from "../controllers/audit-template.controller";
import { authMiddleware } from "../middlewares/auth";
import { requirePermission } from "../middlewares/requirePermission";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();
router.use(authMiddleware);
router.use(requirePermission("admin", "*"));

router.get("/", asyncHandler(list));
router.get("/:id", asyncHandler(getOne));
router.post("/", asyncHandler(create));
router.put("/:id", asyncHandler(update));
router.delete("/:id", asyncHandler(remove));
router.post("/:id/apply", asyncHandler(apply));

export default router;
