// EDIT-038 — Course Tariff CRUD routes.
import { Router } from "express";
import {
  list,
  getOne,
  create,
  update,
  remove,
  calculate,
} from "../controllers/tariff.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();
router.use(authMiddleware);

// O'qish — manager + admin
router.get("/", asyncHandler(list));
router.get("/:id", asyncHandler(getOne));
router.post("/:id/calculate", asyncHandler(calculate));

// CRUD — admin (controller'da userRole tekshirish)
router.post("/", asyncHandler(create));
router.put("/:id", asyncHandler(update));
router.delete("/:id", asyncHandler(remove));

export default router;
