// EDIT-005 — FilterPreset routes
//
// Foydalanuvchilar nomlangan filter to'plamlarini saqlay oladi (sales,
// dashboard va boshqa sahifalar uchun). Auth har user uchun majburiy —
// manager o'z preset'lari + kompaniya shared preset'larini ko'radi; admin
// hammasini boshqaradi.

import { Router } from "express";
import {
  list,
  getOne,
  create,
  update,
  remove,
  share,
} from "../controllers/filter-preset.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();
router.use(authMiddleware);

router.get("/", asyncHandler(list));
router.get("/:id", asyncHandler(getOne));
router.post("/", asyncHandler(create));
router.put("/:id", asyncHandler(update));
router.delete("/:id", asyncHandler(remove));
router.post("/:id/share", asyncHandler(share));

export default router;
