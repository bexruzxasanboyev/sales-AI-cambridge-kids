// EDIT-041 — Manager AmoCRM bog'lanish status routes.
//
// Eslatma: existing `routes/managers.ts` fayliga tegmaslik uchun
// alohida router. Endpoint'lar `/api/managers/...` ostida qayta ulanadi
// (app.ts'da). Yangi endpoint'lar:
//
//   GET /api/managers/amocrm-status              — barcha menejerlar listi
//   GET /api/managers/:id/amocrm-status          — bitta menejer detali
//
// Ushbu router avval mavjud `managers` router'i bilan birga ishlatiladi —
// Express oxirgi mos kelgan route'ni qo'llab-quvvatlaydi.
import { Router } from "express";
import {
  listAmoCRMStatus,
  getAmoCRMStatus,
} from "../controllers/manager-amocrm-status.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();
router.use(authMiddleware);

// Eslatma: bu router '/api/managers' bilan mount bo'ladi, shuning uchun
// quyidagi yo'llar /api/managers/amocrm-status va
// /api/managers/:id/amocrm-status sifatida ochiladi.
router.get("/amocrm-status", asyncHandler(listAmoCRMStatus));
router.get("/:id/amocrm-status", asyncHandler(getAmoCRMStatus));

export default router;
