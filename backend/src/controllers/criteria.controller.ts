import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";
import {
  setupDefaultAuditStages,
  DEFAULT_STAGES,
} from "../services/default-audit-stages";

export const getAll = async (req: Request, res: Response): Promise<void> => {
  try {
    const categories = await prisma.criteriaCategory.findMany({
      where: { companyId: req.companyId },
      include: {
        criteria: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: { sortOrder: "asc" },
    });

    success(res, categories);
  } catch (err) {
    console.error("Get criteria error:", err);
    error(res, "Mezonlarni olishda xatolik");
  }
};

// EDIT-019 — vazn validatsiya: 0–100 oralig'i (% sifatida). null = vazn yo'q.
const normalizeWeight = (raw: unknown): number | null | undefined => {
  if (raw === undefined) return undefined; // PATCH'da o'zgartirilmasin
  if (raw === null) return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.min(100, num);
};

export const createCategory = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, description, weight } = req.body;

    if (!name) {
      error(res, "Kategoriya nomi kiritilishi shart", 400);
      return;
    }

    const w = normalizeWeight(weight);
    const category = await prisma.criteriaCategory.create({
      data: {
        name,
        description: description || null,
        companyId: req.companyId!,
        ...(w !== undefined ? { weight: w } : {}),
      },
      include: { criteria: true },
    });

    success(res, category, 201);
  } catch (err) {
    console.error("Create category error:", err);
    error(res, "Kategoriya yaratishda xatolik");
  }
};

export const updateCategory = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, description, weight } = req.body;

    const category = await prisma.criteriaCategory.findFirst({
      where: { id, companyId: req.companyId },
    });

    if (!category) {
      error(res, "Kategoriya topilmadi", 404);
      return;
    }

    const w = normalizeWeight(weight);
    const updated = await prisma.criteriaCategory.update({
      where: { id },
      data: {
        name,
        description,
        ...(w !== undefined ? { weight: w } : {}),
      },
      include: { criteria: true },
    });

    success(res, updated);
  } catch (err) {
    console.error("Update category error:", err);
    error(res, "Kategoriyani yangilashda xatolik");
  }
};

export const deleteCategory = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const category = await prisma.criteriaCategory.findFirst({
      where: { id, companyId: req.companyId },
    });

    if (!category) {
      error(res, "Kategoriya topilmadi", 404);
      return;
    }

    if (category.name === "Boshqa") {
      error(res, "'Boshqa' kategoriyasi standart kategoriya — uni o'chirib bo'lmaydi", 400);
      return;
    }

    // Cascade o'chirish - mezonlar ham o'chadi
    await prisma.criteria.deleteMany({ where: { categoryId: id } });
    await prisma.criteriaCategory.delete({ where: { id } });

    success(res, { message: "Kategoriya o'chirildi" });
  } catch (err) {
    console.error("Delete category error:", err);
    error(res, "Kategoriyani o'chirishda xatolik");
  }
};

export const createCriteria = async (req: Request, res: Response): Promise<void> => {
  try {
    const { categoryId, name, description, weight } = req.body;

    if (!categoryId || !name || !description) {
      error(res, "Barcha maydonlar to'ldirilishi shart", 400);
      return;
    }

    const category = await prisma.criteriaCategory.findFirst({
      where: { id: categoryId, companyId: req.companyId },
    });

    if (!category) {
      error(res, "Kategoriya topilmadi", 404);
      return;
    }

    const criteria = await prisma.criteria.create({
      data: {
        name,
        description,
        weight: weight || 20,
        categoryId,
      },
    });

    success(res, criteria, 201);
  } catch (err) {
    console.error("Create criteria error:", err);
    error(res, "Mezon yaratishda xatolik");
  }
};

export const updateCriteria = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, description, weight } = req.body;

    const criteria = await prisma.criteria.findUnique({
      where: { id },
      include: { category: true },
    });

    if (!criteria || criteria.category.companyId !== req.companyId) {
      error(res, "Mezon topilmadi", 404);
      return;
    }

    const updated = await prisma.criteria.update({
      where: { id },
      data: { name, description, weight },
    });

    success(res, updated);
  } catch (err) {
    console.error("Update criteria error:", err);
    error(res, "Mezonni yangilashda xatolik");
  }
};

export const deleteCriteria = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const criteria = await prisma.criteria.findUnique({
      where: { id },
      include: { category: true },
    });

    if (!criteria || criteria.category.companyId !== req.companyId) {
      error(res, "Mezon topilmadi", 404);
      return;
    }

    await prisma.criteria.delete({ where: { id } });

    success(res, { message: "Mezon o'chirildi" });
  } catch (err) {
    console.error("Delete criteria error:", err);
    error(res, "Mezonni o'chirishda xatolik");
  }
};

export const reorder = async (req: Request, res: Response): Promise<void> => {
  try {
    const { ids, type } = req.body as { ids: string[]; type?: "category" | "criteria" };
    if (!ids || !Array.isArray(ids)) {
      error(res, "ids kerak", 400);
      return;
    }

    if (type === "category") {
      for (let i = 0; i < ids.length; i++) {
        await prisma.criteriaCategory.update({
          where: { id: ids[i] },
          data: { sortOrder: i + 1 },
        });
      }
    } else {
      for (let i = 0; i < ids.length; i++) {
        await prisma.criteria.update({
          where: { id: ids[i] },
          data: { sortOrder: i + 1 },
        });
      }
    }

    success(res, { message: "Tartib saqlandi" });
  } catch (err) {
    console.error("Reorder criteria error:", err);
    error(res, "Tartibni saqlashda xatolik");
  }
};

/**
 * EDIT-015 + EDIT-018 — POST /api/criteria/setup-default-stages
 *
 * Admin (kompaniya) uchun "Sapronova 7+1" standart audit etaplarini bir martada
 * yaratadi: 7 ta asosiy etap + 1 ostona (`Salomlashish` → `Ostona`).
 *
 * Idempotent — yo'q etaplarni yaratadi, mavjudlarni faqat weight/sortOrder
 * null bo'lsa to'g'rilaydi. `?force=1` query param bilan barcha vaznlarni qayta
 * yozish mumkin.
 *
 * Mavjud custom CriteriaCategory'larga TEGMAYDI — faqat standart 7+1ni qo'yadi.
 */
export const setupDefaultStages = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.companyId) {
      error(res, "Kompaniya identifikatori topilmadi", 401);
      return;
    }

    const force =
      req.body?.force === true ||
      req.body?.force === "true" ||
      req.query?.force === "1" ||
      req.query?.force === "true";

    const result = await setupDefaultAuditStages(req.companyId, { force });

    success(res, {
      companyId: result.companyId,
      parentCreated: result.parentCreated,
      created: result.created,
      updated: result.updated,
      skipped: result.skipped,
      keptCustom: result.keptCustom,
      stagesPlan: DEFAULT_STAGES.map((s) => ({
        name: s.name,
        weight: s.weight,
        sortOrder: s.sortOrder,
        threshold: !!s.threshold,
      })),
      summary: {
        parentCreated: result.parentCreated,
        createdCount: result.created.length,
        updatedCount: result.updated.length,
        skippedCount: result.skipped.length,
        keptCustomCount: result.keptCustom.length,
      },
    });
  } catch (err) {
    console.error("Setup default stages error:", err);
    error(res, "Standart etaplarni o'rnatishda xatolik");
  }
};
