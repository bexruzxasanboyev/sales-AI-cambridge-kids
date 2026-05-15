import { Router } from "express";
import {
  rolesDefaults,
  myPermissions,
  getManagerPermissions,
  updateManagerPermissions,
  listManagersByRole,
  getRolePermissions,
  updateRolePermissions,
} from "../controllers/permissions.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();

router.use(authMiddleware);

// Rol default'lari — UI uchun statik ma'lumot
router.get("/roles", asyncHandler(rolesDefaults));

// Joriy foydalanuvchi uchun effektiv ruxsatlar
router.get("/me", asyncHandler(myPermissions));

// Rolga ko'ra menejerlar ro'yxati (Profil > Manager/ROP tab uchun)
router.get("/managers", asyncHandler(listManagersByRole));

// Kompaniya darajasidagi rol ruxsatlari (Umumiy)
router.get("/role/:role", asyncHandler(getRolePermissions));
router.put("/role/:role", asyncHandler(updateRolePermissions));

// Ma'lum menejer uchun ruxsatlarni olish va saqlash
router.get("/:managerId", asyncHandler(getManagerPermissions));
router.put("/:managerId", asyncHandler(updateManagerPermissions));

export default router;
