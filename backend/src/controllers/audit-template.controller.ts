// EDIT-021 — Audit Template (sozlanadigan checklist) CRUD.
//
// Har kompaniya o'z audit checklist'ini saqlay oladi (etap + ichki mezon
// strukturasi JSON sifatida). "Apply" endpoint shu template'ni
// CriteriaCategory + Criteria jadvallariga ko'chiradi — mavjud kompaniya
// auditini almashtiradi.
//
// Eslatma: ushbu fayl mavjud `criteria.controller.ts` ga tegmaydi. Apply
// operatsiyasi atomik tarzda (transaction) bajariladi — eski criteria
// o'chiriladi, yangi'lari yaratiladi.

import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";

// ─── Helper'lar ────────────────────────────────────────────────────────────

interface TemplateChildCriteria {
  name?: unknown;
  description?: unknown;
  weight?: unknown;
  sortOrder?: unknown;
}

interface TemplateCategory {
  name?: unknown;
  description?: unknown;
  weight?: unknown;
  sortOrder?: unknown;
  criteria?: unknown;
}

// Etap nomidan normalize qilingan string olish
const sanitizeString = (raw: unknown): string => {
  if (typeof raw === "string") return raw.trim();
  if (raw == null) return "";
  return String(raw).trim();
};

// Vazn 0–100 oralig'ida raqam
const sanitizeWeight = (raw: unknown): number | null => {
  if (raw === undefined || raw === null || raw === "") return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.min(100, num);
};

const sanitizeInt = (raw: unknown, fallback = 0): number => {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(num);
};

// `criteria` payloadini normalize qilish — bir xil struktura saqlash uchun
const normalizeCriteriaPayload = (raw: unknown): TemplateCategory[] => {
  if (!Array.isArray(raw)) return [];
  const out: TemplateCategory[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const cat = item as TemplateCategory;
    const name = sanitizeString(cat.name);
    if (!name) return;
    const childArr = Array.isArray(cat.criteria) ? cat.criteria : [];
    const children: TemplateChildCriteria[] = [];
    childArr.forEach((ch, childIdx) => {
      if (!ch || typeof ch !== "object") return;
      const c = ch as TemplateChildCriteria;
      const cName = sanitizeString(c.name);
      if (!cName) return;
      children.push({
        name: cName,
        description: sanitizeString(c.description) || undefined,
        weight: sanitizeWeight(c.weight) ?? 20,
        sortOrder: sanitizeInt(c.sortOrder, childIdx + 1),
      });
    });
    out.push({
      name,
      description: sanitizeString(cat.description) || undefined,
      weight: sanitizeWeight(cat.weight),
      sortOrder: sanitizeInt(cat.sortOrder, idx + 1),
      criteria: children,
    });
  });
  return out;
};

// ─── GET /api/audit-templates ──────────────────────────────────────────────

export const list = async (req: Request, res: Response): Promise<void> => {
  try {
    const templates = await prisma.auditTemplate.findMany({
      where: { companyId: req.companyId, isActive: true },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
    success(res, templates);
  } catch (err) {
    console.error("[audit-template.list]", err);
    error(res, "Template'larni olishda xatolik");
  }
};

// ─── GET /api/audit-templates/:id ──────────────────────────────────────────

export const getOne = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const tpl = await prisma.auditTemplate.findFirst({
      where: { id, companyId: req.companyId },
    });
    if (!tpl) {
      error(res, "Template topilmadi", 404);
      return;
    }
    success(res, tpl);
  } catch (err) {
    console.error("[audit-template.getOne]", err);
    error(res, "Template'ni olishda xatolik");
  }
};

// ─── POST /api/audit-templates ─────────────────────────────────────────────

export const create = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, description, isDefault, criteria } = req.body as {
      name?: unknown;
      description?: unknown;
      isDefault?: unknown;
      criteria?: unknown;
    };

    const cleanName = sanitizeString(name);
    if (!cleanName) {
      error(res, "Template nomi kiritilishi shart", 400);
      return;
    }

    const cleanCriteria = normalizeCriteriaPayload(criteria);
    const wantDefault = Boolean(isDefault);

    // Bir kompaniyada faqat bitta default — agar yangisi default bo'lsa,
    // qolganlarini false qilamiz (transactionda).
    const tpl = await prisma.$transaction(async (tx) => {
      if (wantDefault) {
        await tx.auditTemplate.updateMany({
          where: { companyId: req.companyId!, isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.auditTemplate.create({
        data: {
          companyId: req.companyId!,
          name: cleanName,
          description: sanitizeString(description) || null,
          isDefault: wantDefault,
          criteria: cleanCriteria as unknown as object,
        },
      });
    });

    success(res, tpl, 201);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("Unique constraint")) {
      error(res, "Shu nomli template allaqachon mavjud", 409);
      return;
    }
    console.error("[audit-template.create]", err);
    error(res, "Template yaratishda xatolik");
  }
};

// ─── PUT /api/audit-templates/:id ──────────────────────────────────────────

export const update = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await prisma.auditTemplate.findFirst({
      where: { id, companyId: req.companyId },
    });
    if (!existing) {
      error(res, "Template topilmadi", 404);
      return;
    }

    const { name, description, isDefault, criteria } = req.body as {
      name?: unknown;
      description?: unknown;
      isDefault?: unknown;
      criteria?: unknown;
    };

    const data: Record<string, unknown> = {};
    if (name !== undefined) {
      const cleanName = sanitizeString(name);
      if (!cleanName) {
        error(res, "Template nomi bo'sh bo'la olmaydi", 400);
        return;
      }
      data.name = cleanName;
    }
    if (description !== undefined) {
      data.description = sanitizeString(description) || null;
    }
    if (criteria !== undefined) {
      data.criteria = normalizeCriteriaPayload(criteria) as unknown as object;
    }

    const wantDefault =
      isDefault !== undefined ? Boolean(isDefault) : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      if (wantDefault === true) {
        await tx.auditTemplate.updateMany({
          where: {
            companyId: req.companyId!,
            isDefault: true,
            NOT: { id },
          },
          data: { isDefault: false },
        });
        data.isDefault = true;
      } else if (wantDefault === false) {
        data.isDefault = false;
      }
      return tx.auditTemplate.update({
        where: { id },
        data,
      });
    });

    success(res, updated);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("Unique constraint")) {
      error(res, "Shu nomli template allaqachon mavjud", 409);
      return;
    }
    console.error("[audit-template.update]", err);
    error(res, "Template'ni yangilashda xatolik");
  }
};

// ─── DELETE /api/audit-templates/:id ───────────────────────────────────────
// Soft-delete: isActive = false. Boshqa template'lar bilan munosabat yo'q.

export const remove = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await prisma.auditTemplate.findFirst({
      where: { id, companyId: req.companyId },
    });
    if (!existing) {
      error(res, "Template topilmadi", 404);
      return;
    }
    await prisma.auditTemplate.update({
      where: { id },
      data: { isActive: false, isDefault: false },
    });
    success(res, { message: "Template arxivlandi" });
  } catch (err) {
    console.error("[audit-template.remove]", err);
    error(res, "Template'ni o'chirishda xatolik");
  }
};

// ─── POST /api/audit-templates/:id/apply ───────────────────────────────────
// Template'dagi etap/criteria'larni hozirgi kompaniya CriteriaCategory +
// Criteria jadvallariga ko'chiradi. Mavjud kompaniya criteria'lari (audit
// setup'i) tozalanadi va template asosida qayta yaratiladi.
//
// Diqqat: faqat admin (req.userRole === "company") chaqirishi mumkin.
// `requirePermission("admin", "*")` middleware'i orqali himoyalangan.

export const apply = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const tpl = await prisma.auditTemplate.findFirst({
      where: { id, companyId: req.companyId },
    });
    if (!tpl) {
      error(res, "Template topilmadi", 404);
      return;
    }

    const categories = Array.isArray(tpl.criteria)
      ? (tpl.criteria as unknown as TemplateCategory[])
      : [];

    if (categories.length === 0) {
      error(res, "Template'da kategoriya yo'q — apply qila olmaymiz", 400);
      return;
    }

    // Atomik: existing CriteriaCategory + Criteria'larni o'chiramiz, yangidan
    // template asosida quramiz.
    const result = await prisma.$transaction(async (tx) => {
      // Avval kompaniya kategoriyalari ID'larini olamiz
      const existing = await tx.criteriaCategory.findMany({
        where: { companyId: req.companyId! },
        select: { id: true },
      });
      const existingIds = existing.map((c) => c.id);
      if (existingIds.length > 0) {
        await tx.criteria.deleteMany({
          where: { categoryId: { in: existingIds } },
        });
        await tx.criteriaCategory.deleteMany({
          where: { id: { in: existingIds } },
        });
      }

      let createdCategories = 0;
      let createdCriteria = 0;
      for (let i = 0; i < categories.length; i++) {
        const cat = categories[i];
        const catName = sanitizeString(cat.name);
        if (!catName) continue;
        const catWeight = sanitizeWeight(cat.weight);
        const category = await tx.criteriaCategory.create({
          data: {
            companyId: req.companyId!,
            name: catName,
            description: sanitizeString(cat.description) || null,
            sortOrder: sanitizeInt(cat.sortOrder, i + 1),
            ...(catWeight !== null ? { weight: catWeight } : {}),
          },
        });
        createdCategories++;

        const children = Array.isArray(cat.criteria)
          ? (cat.criteria as TemplateChildCriteria[])
          : [];
        for (let j = 0; j < children.length; j++) {
          const ch = children[j];
          const chName = sanitizeString(ch.name);
          if (!chName) continue;
          const chWeight = sanitizeWeight(ch.weight);
          await tx.criteria.create({
            data: {
              categoryId: category.id,
              name: chName,
              description: sanitizeString(ch.description) || "",
              weight: chWeight !== null ? Math.round(chWeight) : 20,
              sortOrder: sanitizeInt(ch.sortOrder, j + 1),
            },
          });
          createdCriteria++;
        }
      }

      return { createdCategories, createdCriteria };
    });

    success(res, {
      message: "Template kompaniya auditiga qo'llandi",
      templateId: tpl.id,
      ...result,
    });
  } catch (err) {
    console.error("[audit-template.apply]", err);
    error(res, "Template'ni qo'llashda xatolik");
  }
};
