// ─────────────────────────────────────────────────────────────────────────────
// EDIT-022/023/024 — KPI Calculator.
//
// Mas'uliyat:
//   1. Tier-based KPI summa hisoblash (per menejer):
//      umumiy tushirgan summa → tier % → KPI summasi.
//   2. Plan vs Actual progress hisoblash (per menejer yoki kompaniya).
//   3. Sotuvchi summalarini SalesLead jadvalidan agreglatsiya qilish.
//
// Boshqa agent fayllariga tegmaymiz (sales.controller.ts, salaries.ts va h.k.).
// Bu service KPI uchun mustaqil hisoblash logikasini taqdim etadi.
//
// Sotuv summasi qaerdan olinadi:
//   - SalesLead.isSale = true va paymentDate (AmoCRM) yoki closedAt (Bitrix)
//     ichida `periodStart..periodEnd` oralig'iga tushadiganlar.
//   - Bu sales.controller.ts'da ham xuddi shunday qoidalar — ammo biz alohida
//     aggregate qilamiz, bog'liq emas.
// ─────────────────────────────────────────────────────────────────────────────
import { prisma } from "../utils/prisma";

// Plan davrlari uchun helper turi.
export type KpiPeriodType = "monthly" | "quarterly" | "yearly";

// "current-month" | "previous-month" | "current-quarter" | "current-year" | ...
export type KpiPeriodAlias =
  | "current-month"
  | "previous-month"
  | "current-quarter"
  | "current-year"
  | "all-time";

export interface KpiPeriod {
  start: Date | null; // null = all-time
  end: Date | null;
  label: string;
}

export interface ManagerKpi {
  managerId: string;
  managerName: string;
  managerPhotoUrl: string | null;
  totalRevenue: number; // umumiy tushirgan summa (UZS)
  tierName: string | null;
  tierPercentage: number; // 3.0 = 3%
  kpiAmount: number; // KPI summa (UZS) = totalRevenue * tierPercentage / 100
  salesCount: number;
}

export interface KpiPlanProgress {
  planId: string | null;
  managerId: string | null;
  targetAmount: number; // UZS
  actualAmount: number; // UZS
  progressPercent: number; // 0-100 (cap)
  periodStart: Date;
  periodEnd: Date;
  periodType: KpiPeriodType;
}

// ─── BigInt → number helper (UZS summalari uchun) ────────────────────────────
// Eslatma: 10^15 dan kam summalar uchun number xavfsiz (Number.MAX_SAFE_INTEGER
// = ~9.007 * 10^15). KPI summasi taxminan 10^9 atrofida — ehtiyot uchun
// shunchaki Number() qaytaramiz.
const bigToNumber = (b: bigint | null | undefined): number => {
  if (b === null || b === undefined) return 0;
  if (b > BigInt(Number.MAX_SAFE_INTEGER)) return Number.MAX_SAFE_INTEGER;
  return Number(b);
};

// ─── Tier'ni topish — totalRevenue qaysi diapazonga tushadi ──────────────────
const findTierForAmount = (
  rules: Array<{ tierName: string; minAmount: bigint; maxAmount: bigint | null; percentage: number; isActive: boolean }>,
  amount: number,
): { tierName: string; percentage: number } | null => {
  const active = rules.filter((r) => r.isActive);
  if (active.length === 0) return null;
  const big = BigInt(Math.max(0, Math.floor(amount)));
  for (const r of active) {
    if (big < r.minAmount) continue;
    if (r.maxAmount !== null && big >= r.maxAmount) continue;
    return { tierName: r.tierName, percentage: r.percentage };
  }
  return null;
};

// ─── Davrni parse qilish — alias yoki sanalar ───────────────────────────────
/**
 * Period alias'ni Date oralig'iga aylantiradi (Toshkent UTC+5 emas — global UTC,
 * chunki SalesLead'da paymentDate/closedAt UTC). UI Toshkentni o'zi ko'rsatadi.
 */
export const resolvePeriod = (
  alias?: KpiPeriodAlias | string,
  from?: Date | string | null,
  to?: Date | string | null,
): KpiPeriod => {
  // Custom diapazon ustun
  if (from && to) {
    return {
      start: typeof from === "string" ? new Date(from) : from,
      end: typeof to === "string" ? new Date(to) : to,
      label: "Custom",
    };
  }

  const now = new Date();
  switch (alias) {
    case "current-month": {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
      const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));
      return { start, end, label: "Joriy oy" };
    }
    case "previous-month": {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 0, 0, 0));
      const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
      return { start, end, label: "O'tgan oy" };
    }
    case "current-quarter": {
      const q = Math.floor(now.getUTCMonth() / 3);
      const start = new Date(Date.UTC(now.getUTCFullYear(), q * 3, 1, 0, 0, 0, 0));
      const end = new Date(Date.UTC(now.getUTCFullYear(), q * 3 + 3, 1, 0, 0, 0, 0));
      return { start, end, label: "Joriy chorak" };
    }
    case "current-year": {
      const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1, 0, 0, 0, 0));
      const end = new Date(Date.UTC(now.getUTCFullYear() + 1, 0, 1, 0, 0, 0, 0));
      return { start, end, label: "Joriy yil" };
    }
    case "all-time":
    default:
      return { start: null, end: null, label: "Hammasi" };
  }
};

// ─── Sotuvchining umumiy tushirgan summasini hisoblash ───────────────────────
/**
 * `SalesLead.isSale = true` va `paymentDate` (AmoCRM) yoki uning yo'qligida
 * `closedAt` (Bitrix) sana oralig'iga tushadigan sotuvlarning yig'indisi.
 * Period null bo'lsa — all-time.
 */
export const getManagerRevenue = async (
  managerId: string,
  companyId: string,
  period: KpiPeriod,
): Promise<{ revenue: number; salesCount: number }> => {
  const where: Record<string, unknown> = {
    companyId,
    isSale: true,
    responsibleManagerId: managerId,
  };
  if (period.start && period.end) {
    where.OR = [
      { paymentDate: { gte: period.start, lt: period.end } },
      {
        AND: [
          { paymentDate: null },
          { closedAt: { gte: period.start, lt: period.end } },
        ],
      },
    ];
  }
  const rows = await prisma.salesLead.findMany({
    where,
    select: { price: true },
  });
  let revenue = 0;
  for (const r of rows) {
    revenue += r.price || 0;
  }
  return { revenue, salesCount: rows.length };
};

// ─── Per-menejer KPI hisoblash ───────────────────────────────────────────────
/**
 * Bitta menejerning KPI summasi (tier % × umumiy tushum) va plan vs actual.
 */
export const calculateKpi = async (
  managerId: string,
  companyId: string,
  period: KpiPeriod,
): Promise<ManagerKpi> => {
  const manager = await prisma.manager.findFirst({
    where: { id: managerId, companyId },
    select: { id: true, name: true, photoUrl: true },
  });
  if (!manager) {
    throw new Error("Manager topilmadi");
  }

  const rules = await prisma.kpiRule.findMany({
    where: { companyId },
    orderBy: { sortOrder: "asc" },
  });

  const { revenue, salesCount } = await getManagerRevenue(managerId, companyId, period);
  const tier = findTierForAmount(rules, revenue);
  const tierPct = tier?.percentage || 0;
  const kpiAmount = Math.round((revenue * tierPct) / 100);

  return {
    managerId: manager.id,
    managerName: manager.name,
    managerPhotoUrl: manager.photoUrl,
    totalRevenue: revenue,
    tierName: tier?.tierName ?? null,
    tierPercentage: tierPct,
    kpiAmount,
    salesCount,
  };
};

// ─── Kompaniya bo'yicha summary — barcha menejerlar ──────────────────────────
/**
 * Kompaniya ichidagi barcha aktiv sotuvchilarning KPI'sini hisoblaydi.
 * `role: "sotuvchi"` filterlanmaydi — admin/rop ham sotsa ko'rinadi.
 */
export const getCompanyKpiSummary = async (
  companyId: string,
  period: KpiPeriod,
): Promise<{
  period: { start: Date | null; end: Date | null; label: string };
  totalRevenue: number;
  totalKpiAmount: number;
  managers: ManagerKpi[];
}> => {
  const managers = await prisma.manager.findMany({
    where: { companyId, isActive: true },
    select: { id: true, name: true, photoUrl: true },
    orderBy: { name: "asc" },
  });

  const rules = await prisma.kpiRule.findMany({
    where: { companyId },
    orderBy: { sortOrder: "asc" },
  });

  const result: ManagerKpi[] = [];
  let totalRevenue = 0;
  let totalKpiAmount = 0;

  for (const m of managers) {
    const { revenue, salesCount } = await getManagerRevenue(m.id, companyId, period);
    // Sotmagan menejerlarni listdan chiqarmaymiz — admin barcha sotuvchilarni
    // ko'rishi kerak (0 sotuvi bilan ham).
    const tier = findTierForAmount(rules, revenue);
    const tierPct = tier?.percentage || 0;
    const kpiAmount = Math.round((revenue * tierPct) / 100);

    result.push({
      managerId: m.id,
      managerName: m.name,
      managerPhotoUrl: m.photoUrl,
      totalRevenue: revenue,
      tierName: tier?.tierName ?? null,
      tierPercentage: tierPct,
      kpiAmount,
      salesCount,
    });
    totalRevenue += revenue;
    totalKpiAmount += kpiAmount;
  }

  // KPI summasi bo'yicha kamayuvchi tartibda
  result.sort((a, b) => b.kpiAmount - a.kpiAmount);

  return {
    period: { start: period.start, end: period.end, label: period.label },
    totalRevenue,
    totalKpiAmount,
    managers: result,
  };
};

// ─── Plan vs Actual progress ─────────────────────────────────────────────────
/**
 * Bitta menejer (yoki kompaniya) uchun aktiv plan progress'ini qaytaradi.
 * `managerId` null bo'lsa — kompaniya bo'yicha jami plan.
 * Bir nechta plan bo'lsa — eng so'nggi (sana bo'yicha) qaytariladi.
 */
export const getPlanProgress = async (
  companyId: string,
  managerId: string | null,
  period: KpiPeriod,
): Promise<KpiPlanProgress | null> => {
  // Aktiv plan'ni topish — periodStart period.start bilan mos yoki yaqin bo'lgan
  const planWhere: Record<string, unknown> = {
    companyId,
    isActive: true,
    managerId: managerId, // null = company-wide
  };
  if (period.start && period.end) {
    // Plan davri so'rov davrini qoplaydigan bo'lishi kerak (overlap)
    planWhere.AND = [
      { periodEnd: { gt: period.start } },
      { periodStart: { lt: period.end } },
    ];
  }

  const plan = await prisma.kpiPlan.findFirst({
    where: planWhere,
    orderBy: { periodStart: "desc" },
  });

  if (!plan) {
    return null;
  }

  const target = bigToNumber(plan.targetAmount);

  // Actual sum — plan davri ichida sotuvlar.
  // Plan'ning o'z davrini ishlatamiz (faqat shu plan davrida hisoblanadi).
  const planPeriod: KpiPeriod = {
    start: plan.periodStart,
    end: plan.periodEnd,
    label: plan.periodType,
  };

  let actual = 0;
  if (managerId) {
    const { revenue } = await getManagerRevenue(managerId, companyId, planPeriod);
    actual = revenue;
  } else {
    // Kompaniya bo'yicha — barcha menejerlar yig'indisi.
    const where: Record<string, unknown> = {
      companyId,
      isSale: true,
    };
    if (planPeriod.start && planPeriod.end) {
      where.OR = [
        { paymentDate: { gte: planPeriod.start, lt: planPeriod.end } },
        {
          AND: [
            { paymentDate: null },
            { closedAt: { gte: planPeriod.start, lt: planPeriod.end } },
          ],
        },
      ];
    }
    const rows = await prisma.salesLead.findMany({
      where,
      select: { price: true },
    });
    actual = rows.reduce((sum, r) => sum + (r.price || 0), 0);
  }

  const progressPercent =
    target > 0 ? Math.min(100, Math.round((actual / target) * 1000) / 10) : 0;

  return {
    planId: plan.id,
    managerId: plan.managerId,
    targetAmount: target,
    actualAmount: actual,
    progressPercent,
    periodStart: plan.periodStart,
    periodEnd: plan.periodEnd,
    periodType: plan.periodType as KpiPeriodType,
  };
};

// ─── Default tier'lar (boshlang'ich seed) ────────────────────────────────────
/**
 * Kompaniya birinchi marta KPI sahifasiga kirganda — default tier'lar yaratish
 * uchun (faqat agar `KpiRule` bo'sh bo'lsa). Plandan misol:
 *   Tier 1: 0 — 200M → 3%
 *   Tier 2: 200M — 500M → 4%
 *   Tier 3: 500M+ → 5%
 */
export const DEFAULT_KPI_TIERS: Array<{
  tierName: string;
  minAmount: bigint;
  maxAmount: bigint | null;
  percentage: number;
  sortOrder: number;
}> = [
  { tierName: "Tier 1", minAmount: BigInt(0), maxAmount: BigInt(200_000_000), percentage: 3, sortOrder: 1 },
  { tierName: "Tier 2", minAmount: BigInt(200_000_000), maxAmount: BigInt(500_000_000), percentage: 4, sortOrder: 2 },
  { tierName: "Tier 3", minAmount: BigInt(500_000_000), maxAmount: null, percentage: 5, sortOrder: 3 },
];
