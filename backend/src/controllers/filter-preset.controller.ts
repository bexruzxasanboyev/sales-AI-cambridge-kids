// EDIT-005 — FilterPreset CRUD controller
//
// Saqlanadigan filter to'plamlari ("self-filter"). Foydalanuvchi har sahifada
// (sales, dashboard, leads va h.k.) bir nechta nomlangan filter sozlamalarni
// yaratishi va keyin tezda qaytarish uchun dropdown'dan tanlay olishi mumkin.
//
// Misol use-case: Saidahmad har safar "40-potok bugungi formada kelganlar"
// filterni qo'lda 5 marta o'rnatadi. Endi shuni "40-potok bugungi" deb saqlab,
// keyingi safar bitta klik bilan tanlashi mumkin.
//
// Endpoint'lar:
//   GET    /api/filter-presets?pageContext=sales
//   POST   /api/filter-presets
//   PUT    /api/filter-presets/:id
//   DELETE /api/filter-presets/:id
//   POST   /api/filter-presets/:id/share  (faqat admin — isShared=true)

import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";

// Ruxsat etilgan pageContext qiymatlari — boshqa qiymat kelganda 400 qaytaramiz
const ALLOWED_PAGE_CONTEXTS = new Set<string>([
  "sales",
  "dashboard",
  "leads",
  "audit",
  "audio",
  "voronka",
  "rating",
]);

const sanitizeName = (raw: unknown): string => {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, 200);
};

const sanitizePageContext = (raw: unknown): string | null => {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (!ALLOWED_PAGE_CONTEXTS.has(v)) return null;
  return v;
};

// `criteria` ixtiyoriy JSON — istalgan struktura bo'lishi mumkin.
// Lekin xavfsizlik uchun max sizeni cheklaymiz (~16 KB JSON).
const MAX_CRITERIA_JSON_LEN = 16 * 1024;
const sanitizeCriteria = (raw: unknown): unknown => {
  if (raw == null || typeof raw !== "object") return {};
  try {
    const str = JSON.stringify(raw);
    if (str.length > MAX_CRITERIA_JSON_LEN) return null;
    return JSON.parse(str);
  } catch {
    return null;
  }
};

// userId scope:
//   - manager login → req.managerId
//   - company login (admin) → null
const resolveUserId = (req: Request): string | null => {
  if (req.userRole === "manager" && req.managerId) return req.managerId;
  return null;
};

// ─── GET /api/filter-presets?pageContext=sales ─────────────────────────────
// Foydalanuvchining shaxsiy preset'lari + kompaniyaning shared preset'lari.

export const list = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = req.companyId!;
    const pageContext = sanitizePageContext(req.query.pageContext);
    const userId = resolveUserId(req);

    const where: Record<string, unknown> = { companyId };
    if (pageContext) where.pageContext = pageContext;

    // user'ning o'z preset'lari + boshqa user'lar tomonidan shared qilinganlar.
    // Admin (userId=null) bo'lsa: shu kompaniyaning barcha preset'lari (admin har
    // doim hammasini ko'radi).
    if (userId !== null) {
      where.OR = [
        { userId },           // user'ning shaxsiy
        { isShared: true },   // shared (kompaniya bo'ylab)
      ];
    }

    const presets = await prisma.filterPreset.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
    });
    success(res, presets);
  } catch (err) {
    console.error("[filter-preset.list]", err);
    error(res, "Filter preset'larni olishda xatolik");
  }
};

// ─── GET /api/filter-presets/:id ───────────────────────────────────────────

export const getOne = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const companyId = req.companyId!;
    const userId = resolveUserId(req);

    const preset = await prisma.filterPreset.findFirst({
      where: { id, companyId },
    });
    if (!preset) {
      error(res, "Preset topilmadi", 404);
      return;
    }
    // Manager faqat o'z preseti yoki shared'larni ko'ra oladi
    if (userId !== null && preset.userId !== userId && !preset.isShared) {
      error(res, "Preset topilmadi", 404);
      return;
    }
    success(res, preset);
  } catch (err) {
    console.error("[filter-preset.getOne]", err);
    error(res, "Preset'ni olishda xatolik");
  }
};

// ─── POST /api/filter-presets ──────────────────────────────────────────────

export const create = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = req.companyId!;
    const userId = resolveUserId(req);

    const { name, pageContext, criteria, isShared } = req.body as {
      name?: unknown;
      pageContext?: unknown;
      criteria?: unknown;
      isShared?: unknown;
    };

    const cleanName = sanitizeName(name);
    if (!cleanName) {
      error(res, "Preset nomi kiritilishi shart", 400);
      return;
    }
    const cleanCtx = sanitizePageContext(pageContext);
    if (!cleanCtx) {
      error(res, "pageContext yaroqsiz yoki kiritilmagan", 400);
      return;
    }
    const cleanCriteria = sanitizeCriteria(criteria);
    if (cleanCriteria === null) {
      error(res, "criteria JSON yaroqsiz yoki juda katta", 400);
      return;
    }
    // Faqat admin (company login) shared yarata oladi
    const wantShared = Boolean(isShared) && req.userRole === "company";

    const preset = await prisma.filterPreset.create({
      data: {
        companyId,
        userId,
        name: cleanName,
        pageContext: cleanCtx,
        criteria: cleanCriteria as object,
        isShared: wantShared,
      },
    });
    success(res, preset, 201);
  } catch (err) {
    console.error("[filter-preset.create]", err);
    error(res, "Preset yaratishda xatolik");
  }
};

// ─── PUT /api/filter-presets/:id ───────────────────────────────────────────

export const update = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const companyId = req.companyId!;
    const userId = resolveUserId(req);

    const existing = await prisma.filterPreset.findFirst({
      where: { id, companyId },
    });
    if (!existing) {
      error(res, "Preset topilmadi", 404);
      return;
    }
    // Faqat egasi yoki admin tahrirlay oladi
    if (req.userRole === "manager" && existing.userId !== userId) {
      error(res, "Bu preset'ni o'zgartirishga ruxsat yo'q", 403);
      return;
    }

    const { name, criteria, isShared } = req.body as {
      name?: unknown;
      criteria?: unknown;
      isShared?: unknown;
    };

    const data: Record<string, unknown> = {};
    if (name !== undefined) {
      const cleanName = sanitizeName(name);
      if (!cleanName) {
        error(res, "Preset nomi bo'sh bo'la olmaydi", 400);
        return;
      }
      data.name = cleanName;
    }
    if (criteria !== undefined) {
      const cleanCriteria = sanitizeCriteria(criteria);
      if (cleanCriteria === null) {
        error(res, "criteria JSON yaroqsiz yoki juda katta", 400);
        return;
      }
      data.criteria = cleanCriteria as object;
    }
    // isShared faqat admin tomonidan o'zgartiriladi
    if (isShared !== undefined && req.userRole === "company") {
      data.isShared = Boolean(isShared);
    }

    const updated = await prisma.filterPreset.update({
      where: { id },
      data,
    });
    success(res, updated);
  } catch (err) {
    console.error("[filter-preset.update]", err);
    error(res, "Preset'ni yangilashda xatolik");
  }
};

// ─── DELETE /api/filter-presets/:id ────────────────────────────────────────

export const remove = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const companyId = req.companyId!;
    const userId = resolveUserId(req);

    const existing = await prisma.filterPreset.findFirst({
      where: { id, companyId },
    });
    if (!existing) {
      error(res, "Preset topilmadi", 404);
      return;
    }
    // Manager faqat o'z preset'ini o'chira oladi. Admin esa hammasini.
    if (req.userRole === "manager" && existing.userId !== userId) {
      error(res, "Bu preset'ni o'chirishga ruxsat yo'q", 403);
      return;
    }

    await prisma.filterPreset.delete({ where: { id } });
    success(res, { message: "Preset o'chirildi" });
  } catch (err) {
    console.error("[filter-preset.remove]", err);
    error(res, "Preset'ni o'chirishda xatolik");
  }
};

// ─── POST /api/filter-presets/:id/share ────────────────────────────────────
// Admin uchun: preset'ni `isShared=true` qiladi (boshqa user'lar ham ko'rsin).

export const share = async (req: Request, res: Response): Promise<void> => {
  try {
    if (req.userRole !== "company") {
      error(res, "Faqat admin shared qila oladi", 403);
      return;
    }
    const { id } = req.params;
    const companyId = req.companyId!;
    const { isShared } = req.body as { isShared?: unknown };

    const existing = await prisma.filterPreset.findFirst({
      where: { id, companyId },
    });
    if (!existing) {
      error(res, "Preset topilmadi", 404);
      return;
    }
    const wantShared = isShared === undefined ? true : Boolean(isShared);
    const updated = await prisma.filterPreset.update({
      where: { id },
      data: { isShared: wantShared },
    });
    success(res, updated);
  } catch (err) {
    console.error("[filter-preset.share]", err);
    error(res, "Preset'ni shared qilishda xatolik");
  }
};
