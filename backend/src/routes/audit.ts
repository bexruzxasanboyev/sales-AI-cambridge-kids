import { Router, Request, Response, NextFunction } from "express";
import { getAuditOverview } from "../controllers/audit.controller";
import { setupDefaultStages } from "../controllers/criteria.controller";
import { authMiddleware } from "../middlewares/auth";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();
router.use(authMiddleware);

router.get("/overview", asyncHandler(getAuditOverview));

// EDIT-015 + EDIT-018 — admin (kompaniya roli) uchun 7+1 standart audit
// etaplarini boshlang'ich qilib qo'yish. Faqat company token bilan ishlaydi
// (sotuvchi rolida xatolik beradi — audit kategoriyalarini menejer o'zgartira
// olmasligi kerak).
const requireCompanyRole = (req: Request, res: Response, next: NextFunction): void => {
  if (req.userRole !== "company") {
    res.status(403).json({ success: false, error: "Faqat admin (kompaniya) ruxsati bor" });
    return;
  }
  next();
};

router.post(
  "/setup-default-stages",
  requireCompanyRole,
  asyncHandler(setupDefaultStages),
);

export default router;
