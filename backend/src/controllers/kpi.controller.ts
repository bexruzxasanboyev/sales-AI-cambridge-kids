// ─────────────────────────────────────────────────────────────────────────────
// EDIT-022/023/024 — KPI Controller.
//
// Endpointlar:
//   GET    /api/kpi/my                          — sotuvchi (manager) o'z KPI'si
//   GET    /api/kpi/manager/:id?period=current-month — admin: bir menejer KPI'si
//   GET    /api/kpi/company-summary?period=current-month — admin: barchasi
//   GET    /api/kpi/rules                       — kompaniya tier'lari
//   PUT    /api/kpi/rules                       — admin: tier'larni saqlash (bulk)
//   GET    /api/kpi/plans                       — admin: barcha plan'lar listi
//   POST   /api/kpi/plans                       — admin: yangi plan yaratish
//   PUT    /api/kpi/plans/:id                   — admin: plan tahrirlash
//   DELETE /api/kpi/plans/:id                   — admin: plan o'chirish (soft)
//   GET    /api/kpi/plan-progress?managerId=&period=  — plan vs actual progress
//
// Permission qoidasi:
//   - `userRole === "company"` (admin) — barcha endpoint'lar.
//   - `userRole === "manager"` — faqat `/api/kpi/my` va o'z `managerId` bilan
//     `/api/kpi/manager/:id` va `/api/kpi/plan-progress?managerId=<self>`.
//   - Tier'lar va plan'larni CRUD qilish faqat admin huquqida.
//
// Google Sheets integratsiyasi (EDIT-023) — finans ulanmaganda Sheets'dan
// summa olish — hozir TODO sifatida qoldirilgan. Sotuv summalari SalesLead
// jadvalidan olinadi (AmoCRM/Bitrix sync orqali).
// ─────────────────────────────────────────────────────────────────────────────
import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";
import {
  calculateKpi,
  getCompanyKpiSummary,
  getPlanProgress,
  resolvePeriod,
  DEFAULT_KPI_TIERS,
  KpiPeriodAlias,
} from "../services/kpi-calculator";

// ─── Helpers ─────────────────────────────────────────────────────────────────

const parsePeriodParam = (req: Request) => {
  const period = (req.query.period as string) || "current-month";
  const from = req.query.from as string | undefined;
  const to = req.query.to as string | undefined;
  return resolvePeriod(period as KpiPeriodAlias, from, to);
};

const requireAdmin = (req: Request, res: Response): boolean => {
  if (req.userRole !== "company") {
    error(res, "Faqat kompaniya admini ushbu amalga ruxsat etilgan", 403);
    return false;
  }
  return true;
};

// BigInt'ni JSON'da qaytarish uchun string'ga aylantirish.
// JSON.stringify BigInt'ni qo'llab-quvvatlamaydi.
const bigToStr = (b: bigint | null | undefined): string | null => {
  if (b === null || b === undefined) return null;
  return b.toString();
};

const serializeRule = (r: {
  id: string;
  companyId: string;
  tierName: string;
  minAmount: bigint;
  maxAmount: bigint | null;
  percentage: number;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: r.id,
  companyId: r.companyId,
  tierName: r.tierName,
  minAmount: bigToStr(r.minAmount),
  maxAmount: bigToStr(r.maxAmount),
  percentage: r.percentage,
  sortOrder: r.sortOrder,
  isActive: r.isActive,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

const serializePlan = (p: {
  id: string;
  companyId: string;
  managerId: string | null;
  periodType: string;
  periodStart: Date;
  periodEnd: Date;
  targetAmount: bigint;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: p.id,
  companyId: p.companyId,
  managerId: p.managerId,
  periodType: p.periodType,
  periodStart: p.periodStart,
  periodEnd: p.periodEnd,
  targetAmount: bigToStr(p.targetAmount),
  isActive: p.isActive,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
});

// ─── GET /api/kpi/my — sotuvchi o'z KPI'si ───────────────────────────────────
export async function getMyKpi(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (req.userRole !== "manager" || !req.managerId) {
    error(res, "Faqat sotuvchi (manager) chaqirishi mumkin", 403);
    return;
  }

  const period = parsePeriodParam(req);
  try {
    const kpi = await calculateKpi(req.managerId, req.companyId, period);
    const planProgress = await getPlanProgress(req.companyId, req.managerId, period);
    success(res, {
      period: {
        start: period.start,
        end: period.end,
        label: period.label,
      },
      kpi,
      plan: planProgress,
    });
  } catch (err) {
    console.error("[kpi.getMyKpi]", err);
    error(res, "KPI hisoblashda xato");
  }
}

// ─── GET /api/kpi/manager/:id — admin uchun menejer KPI'si ───────────────────
export async function getManagerKpi(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  const targetId = req.params.id;
  if (!targetId) {
    error(res, "Manager ID kerak", 400);
    return;
  }

  // Manager faqat o'zini ko'rishi mumkin (admin barchasini)
  if (req.userRole === "manager" && req.managerId !== targetId) {
    error(res, "Faqat o'z KPI'ingizni ko'rishingiz mumkin", 403);
    return;
  }

  // Cross-company himoyasi
  const manager = await prisma.manager.findFirst({
    where: { id: targetId, companyId: req.companyId },
    select: { id: true },
  });
  if (!manager) {
    error(res, "Menejer topilmadi", 404);
    return;
  }

  const period = parsePeriodParam(req);
  try {
    const kpi = await calculateKpi(targetId, req.companyId, period);
    const planProgress = await getPlanProgress(req.companyId, targetId, period);
    success(res, {
      period: { start: period.start, end: period.end, label: period.label },
      kpi,
      plan: planProgress,
    });
  } catch (err) {
    console.error("[kpi.getManagerKpi]", err);
    error(res, "KPI hisoblashda xato");
  }
}

// ─── GET /api/kpi/company-summary — admin barcha menejerlar ──────────────────
export async function getCompanySummary(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (!requireAdmin(req, res)) return;

  const period = parsePeriodParam(req);
  try {
    const summary = await getCompanyKpiSummary(req.companyId, period);
    // Kompaniya bo'yicha plan progress'ini ham qo'shamiz (managerId = null)
    const companyPlan = await getPlanProgress(req.companyId, null, period);
    success(res, {
      ...summary,
      companyPlan,
    });
  } catch (err) {
    console.error("[kpi.getCompanySummary]", err);
    error(res, "Kompaniya KPI summary'da xato");
  }
}

// ─── GET /api/kpi/rules — tier'lar ───────────────────────────────────────────
export async function getRules(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }

  const rules = await prisma.kpiRule.findMany({
    where: { companyId: req.companyId },
    orderBy: { sortOrder: "asc" },
  });
  success(res, rules.map(serializeRule));
}

// ─── PUT /api/kpi/rules — admin bulk save tier'lar ───────────────────────────
/**
 * Body: { rules: [{ tierName, minAmount, maxAmount, percentage, sortOrder?, isActive? }] }
 * Bu endpoint kompaniya tier'larini to'liq almashtiradi (delete + create).
 * Atomik transaction.
 *
 * minAmount/maxAmount: number yoki string sifatida (BigInt'ga konvertatsiya).
 */
export async function setRules(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (!requireAdmin(req, res)) return;

  const body = req.body as { rules?: unknown };
  if (!Array.isArray(body.rules)) {
    error(res, "rules massiv ko'rinishida bo'lishi kerak", 400);
    return;
  }

  // Validatsiya + normalize
  const normalized: Array<{
    tierName: string;
    minAmount: bigint;
    maxAmount: bigint | null;
    percentage: number;
    sortOrder: number;
    isActive: boolean;
  }> = [];

  for (let i = 0; i < body.rules.length; i++) {
    const raw = body.rules[i] as Record<string, unknown>;
    if (!raw || typeof raw !== "object") continue;

    const tierName = typeof raw.tierName === "string" ? raw.tierName.trim() : "";
    if (!tierName) {
      error(res, `[${i}] tierName bo'sh bo'lmasligi kerak`, 400);
      return;
    }
    const percentage = Number(raw.percentage);
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
      error(res, `[${i}] percentage 0-100 oralig'ida raqam bo'lishi kerak`, 400);
      return;
    }
    let minAmount: bigint;
    try {
      minAmount = BigInt(typeof raw.minAmount === "string" ? raw.minAmount : Math.floor(Number(raw.minAmount) || 0));
    } catch {
      error(res, `[${i}] minAmount yaroqsiz`, 400);
      return;
    }
    if (minAmount < BigInt(0)) {
      error(res, `[${i}] minAmount manfiy bo'lmasligi kerak`, 400);
      return;
    }
    let maxAmount: bigint | null = null;
    if (raw.maxAmount !== null && raw.maxAmount !== undefined && raw.maxAmount !== "") {
      try {
        maxAmount = BigInt(typeof raw.maxAmount === "string" ? raw.maxAmount : Math.floor(Number(raw.maxAmount) || 0));
      } catch {
        error(res, `[${i}] maxAmount yaroqsiz`, 400);
        return;
      }
      if (maxAmount !== null && maxAmount <= minAmount) {
        error(res, `[${i}] maxAmount minAmount'dan katta bo'lishi kerak`, 400);
        return;
      }
    }
    const sortOrder =
      raw.sortOrder !== undefined && Number.isFinite(Number(raw.sortOrder))
        ? Math.round(Number(raw.sortOrder))
        : i + 1;
    const isActive = raw.isActive === undefined ? true : Boolean(raw.isActive);

    normalized.push({ tierName, minAmount, maxAmount, percentage, sortOrder, isActive });
  }

  // Tier'larning bir-biriga zid bo'lmasligini tekshiramiz (sort qilib overlap check)
  const sorted = [...normalized].sort((a, b) => {
    if (a.minAmount === b.minAmount) return 0;
    return a.minAmount < b.minAmount ? -1 : 1;
  });
  for (let i = 0; i < sorted.length - 1; i++) {
    const cur = sorted[i];
    const next = sorted[i + 1];
    if (cur.maxAmount === null) {
      error(res, `Tier "${cur.tierName}" maxAmount yo'q, lekin keyin yana tier bor`, 400);
      return;
    }
    if (next.minAmount < cur.maxAmount) {
      error(res, `Tier'lar diapazonida overlap bor: "${cur.tierName}" va "${next.tierName}"`, 400);
      return;
    }
  }

  // Atomik almashtirish
  const saved = await prisma.$transaction(async (tx) => {
    await tx.kpiRule.deleteMany({ where: { companyId: req.companyId! } });
    if (normalized.length === 0) return [];
    const created = [];
    for (const r of normalized) {
      const row = await tx.kpiRule.create({
        data: {
          companyId: req.companyId!,
          tierName: r.tierName,
          minAmount: r.minAmount,
          maxAmount: r.maxAmount,
          percentage: r.percentage,
          sortOrder: r.sortOrder,
          isActive: r.isActive,
        },
      });
      created.push(row);
    }
    return created;
  });

  success(res, saved.map(serializeRule));
}

// ─── POST /api/kpi/rules/seed-defaults — default tier'larni yaratish ─────────
/**
 * Faqat kompaniyada KpiRule bo'sh bo'lsa, default tier'larni yaratadi.
 * Aks holda 409 — admin avval mavjudlarini o'chirishi kerak.
 */
export async function seedDefaultRules(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (!requireAdmin(req, res)) return;

  const count = await prisma.kpiRule.count({ where: { companyId: req.companyId } });
  if (count > 0) {
    error(res, "Tier'lar allaqachon mavjud", 409);
    return;
  }

  const created = await prisma.$transaction(async (tx) => {
    const rows = [];
    for (const t of DEFAULT_KPI_TIERS) {
      const row = await tx.kpiRule.create({
        data: {
          companyId: req.companyId!,
          tierName: t.tierName,
          minAmount: t.minAmount,
          maxAmount: t.maxAmount,
          percentage: t.percentage,
          sortOrder: t.sortOrder,
          isActive: true,
        },
      });
      rows.push(row);
    }
    return rows;
  });
  success(res, created.map(serializeRule), 201);
}

// ─── GET /api/kpi/plans — admin barcha plan'lar ──────────────────────────────
export async function getPlans(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }

  const where: Record<string, unknown> = { companyId: req.companyId };
  // Manager faqat o'z plan'larini ko'radi
  if (req.userRole === "manager" && req.managerId) {
    where.managerId = req.managerId;
  }
  if (req.query.activeOnly === "1") {
    where.isActive = true;
  }

  const plans = await prisma.kpiPlan.findMany({
    where,
    include: {
      manager: { select: { id: true, name: true, photoUrl: true } },
    },
    orderBy: { periodStart: "desc" },
  });
  success(
    res,
    plans.map((p) => ({
      ...serializePlan(p),
      manager: p.manager,
    })),
  );
}

// ─── POST /api/kpi/plans — admin yangi plan yaratish ─────────────────────────
/**
 * Body: { managerId?, periodType, periodStart, periodEnd, targetAmount }
 */
export async function createPlan(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (!requireAdmin(req, res)) return;

  const body = req.body as {
    managerId?: string | null;
    periodType?: string;
    periodStart?: string;
    periodEnd?: string;
    targetAmount?: number | string;
  };

  const periodType = (body.periodType || "monthly").trim();
  if (!["monthly", "quarterly", "yearly"].includes(periodType)) {
    error(res, "periodType 'monthly', 'quarterly' yoki 'yearly' bo'lishi kerak", 400);
    return;
  }

  const periodStart = body.periodStart ? new Date(body.periodStart) : null;
  const periodEnd = body.periodEnd ? new Date(body.periodEnd) : null;
  if (!periodStart || !periodEnd || isNaN(periodStart.getTime()) || isNaN(periodEnd.getTime())) {
    error(res, "periodStart va periodEnd to'g'ri sanalar bo'lishi kerak", 400);
    return;
  }
  if (periodEnd <= periodStart) {
    error(res, "periodEnd periodStart'dan keyin bo'lishi kerak", 400);
    return;
  }

  let target: bigint;
  try {
    target = BigInt(typeof body.targetAmount === "string" ? body.targetAmount : Math.floor(Number(body.targetAmount) || 0));
  } catch {
    error(res, "targetAmount yaroqsiz", 400);
    return;
  }
  if (target <= BigInt(0)) {
    error(res, "targetAmount > 0 bo'lishi kerak", 400);
    return;
  }

  // Manager mavjudligini tekshirish (agar berilgan bo'lsa)
  let managerId: string | null = null;
  if (body.managerId) {
    const m = await prisma.manager.findFirst({
      where: { id: body.managerId, companyId: req.companyId },
      select: { id: true },
    });
    if (!m) {
      error(res, "Menejer topilmadi", 404);
      return;
    }
    managerId = m.id;
  }

  const plan = await prisma.kpiPlan.create({
    data: {
      companyId: req.companyId,
      managerId,
      periodType,
      periodStart,
      periodEnd,
      targetAmount: target,
      isActive: true,
    },
  });
  success(res, serializePlan(plan), 201);
}

// ─── PUT /api/kpi/plans/:id — admin plan tahrirlash ──────────────────────────
export async function updatePlan(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (!requireAdmin(req, res)) return;

  const id = req.params.id;
  const existing = await prisma.kpiPlan.findFirst({
    where: { id, companyId: req.companyId },
  });
  if (!existing) {
    error(res, "Plan topilmadi", 404);
    return;
  }

  const body = req.body as {
    periodType?: string;
    periodStart?: string;
    periodEnd?: string;
    targetAmount?: number | string;
    isActive?: boolean;
    managerId?: string | null;
  };

  const data: Record<string, unknown> = {};

  if (body.periodType !== undefined) {
    if (!["monthly", "quarterly", "yearly"].includes(body.periodType)) {
      error(res, "periodType yaroqsiz", 400);
      return;
    }
    data.periodType = body.periodType;
  }
  if (body.periodStart !== undefined) {
    const d = new Date(body.periodStart);
    if (isNaN(d.getTime())) {
      error(res, "periodStart yaroqsiz", 400);
      return;
    }
    data.periodStart = d;
  }
  if (body.periodEnd !== undefined) {
    const d = new Date(body.periodEnd);
    if (isNaN(d.getTime())) {
      error(res, "periodEnd yaroqsiz", 400);
      return;
    }
    data.periodEnd = d;
  }
  if (body.targetAmount !== undefined) {
    let target: bigint;
    try {
      target = BigInt(typeof body.targetAmount === "string" ? body.targetAmount : Math.floor(Number(body.targetAmount) || 0));
    } catch {
      error(res, "targetAmount yaroqsiz", 400);
      return;
    }
    if (target <= BigInt(0)) {
      error(res, "targetAmount > 0 bo'lishi kerak", 400);
      return;
    }
    data.targetAmount = target;
  }
  if (body.isActive !== undefined) {
    data.isActive = Boolean(body.isActive);
  }
  if (body.managerId !== undefined) {
    if (body.managerId === null) {
      data.managerId = null;
    } else {
      const m = await prisma.manager.findFirst({
        where: { id: body.managerId, companyId: req.companyId },
        select: { id: true },
      });
      if (!m) {
        error(res, "Menejer topilmadi", 404);
        return;
      }
      data.managerId = m.id;
    }
  }

  const updated = await prisma.kpiPlan.update({
    where: { id },
    data,
  });
  success(res, serializePlan(updated));
}

// ─── DELETE /api/kpi/plans/:id — soft delete ─────────────────────────────────
export async function deletePlan(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (!requireAdmin(req, res)) return;

  const id = req.params.id;
  const existing = await prisma.kpiPlan.findFirst({
    where: { id, companyId: req.companyId },
  });
  if (!existing) {
    error(res, "Plan topilmadi", 404);
    return;
  }
  await prisma.kpiPlan.update({
    where: { id },
    data: { isActive: false },
  });
  success(res, { message: "Plan arxivlandi" });
}

// ─── GET /api/kpi/plan-progress — plan vs actual ─────────────────────────────
/**
 * Query: managerId? (null = kompaniya), period=current-month, from/to (custom)
 * Manager faqat o'z progress'ini olishi mumkin.
 */
export async function getPlanProgressApi(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  const managerId = (req.query.managerId as string) || null;

  // Manager faqat o'zini so'rashi mumkin
  if (req.userRole === "manager") {
    if (managerId && managerId !== req.managerId) {
      error(res, "Faqat o'z plan'ingizni ko'rishingiz mumkin", 403);
      return;
    }
    // managerId yo'q bo'lsa — manager o'zini avtomatik so'raydi
    const period = parsePeriodParam(req);
    const progress = await getPlanProgress(req.companyId, req.managerId!, period);
    success(res, progress);
    return;
  }

  // Admin — managerId yoki null
  // Agar managerId berilgan bo'lsa, kompaniya tegishliligini tekshirish
  if (managerId) {
    const m = await prisma.manager.findFirst({
      where: { id: managerId, companyId: req.companyId },
      select: { id: true },
    });
    if (!m) {
      error(res, "Menejer topilmadi", 404);
      return;
    }
  }

  const period = parsePeriodParam(req);
  const progress = await getPlanProgress(req.companyId, managerId, period);
  success(res, progress);
}
