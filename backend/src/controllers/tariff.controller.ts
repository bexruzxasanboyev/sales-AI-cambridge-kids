// ─────────────────────────────────────────────────────────────────────────────
// EDIT-038 — Course Tariff (Konsultant tarif) CRUD.
//
// Endpointlar:
//   GET    /api/tariffs                 — kompaniyaning barcha tariflari listi
//   GET    /api/tariffs/:id             — bitta tarif detali
//   POST   /api/tariffs                 — admin: yangi tarif yaratish
//   PUT    /api/tariffs/:id             — admin: tarif tahrirlash
//   DELETE /api/tariffs/:id             — admin: tarifni soft-delete (isActive=false)
//   POST   /api/tariffs/:id/calculate   — chegirma bilan yakuniy narxni hisoblash
//
// Permission qoidasi:
//   - Sotuvchi (`userRole === "manager"`) — faqat o'qiy oladi (GET).
//   - Admin (`userRole === "company"`) — to'liq CRUD.
//
// Bu fayl mavjud kontrollerlarga tegmaydi — mustaqil module.
// ─────────────────────────────────────────────────────────────────────────────
import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";

// ─── Helpers ─────────────────────────────────────────────────────────────────

const requireAdmin = (req: Request, res: Response): boolean => {
  if (req.userRole !== "company") {
    error(res, "Faqat kompaniya admini ushbu amalga ruxsat etilgan", 403);
    return false;
  }
  return true;
};

const bigToStr = (b: bigint | null | undefined): string | null => {
  if (b === null || b === undefined) return null;
  return b.toString();
};

const serializeTariff = (t: {
  id: string;
  companyId: string;
  name: string;
  description: string | null;
  basePrice: bigint;
  monthCount: number;
  startMonth: number;
  discounts: unknown;
  smsEnabled: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: t.id,
  companyId: t.companyId,
  name: t.name,
  description: t.description,
  basePrice: bigToStr(t.basePrice),
  monthCount: t.monthCount,
  startMonth: t.startMonth,
  discounts: t.discounts ?? [],
  smsEnabled: t.smsEnabled,
  isActive: t.isActive,
  sortOrder: t.sortOrder,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});

interface TariffDiscount {
  name: string;
  type: "percent" | "fixed";
  value: number;
  condition?: string;
}

const sanitizeDiscount = (raw: unknown): TariffDiscount | null => {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  const name = typeof d.name === "string" ? d.name.trim() : "";
  const type = d.type === "percent" || d.type === "fixed" ? d.type : null;
  const value = Number(d.value);
  if (!name || !type) return null;
  if (!Number.isFinite(value) || value < 0) return null;
  // percent uchun cap 100
  const safeValue = type === "percent" ? Math.min(100, value) : Math.floor(value);
  const condition = typeof d.condition === "string" ? d.condition.trim() : undefined;
  return {
    name,
    type,
    value: safeValue,
    ...(condition ? { condition } : {}),
  };
};

const sanitizeDiscounts = (raw: unknown): TariffDiscount[] => {
  if (!Array.isArray(raw)) return [];
  const out: TariffDiscount[] = [];
  for (const item of raw) {
    const d = sanitizeDiscount(item);
    if (d) out.push(d);
  }
  return out;
};

// ─── GET /api/tariffs ─────────────────────────────────────────────────────────
export async function list(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  const includeInactive =
    req.query.includeInactive === "1" || req.query.includeInactive === "true";
  const tariffs = await prisma.courseTariff.findMany({
    where: {
      companyId: req.companyId,
      ...(includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });
  success(res, tariffs.map(serializeTariff));
}

// ─── GET /api/tariffs/:id ─────────────────────────────────────────────────────
export async function getOne(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  const tariff = await prisma.courseTariff.findFirst({
    where: { id: req.params.id, companyId: req.companyId },
  });
  if (!tariff) {
    error(res, "Tarif topilmadi", 404);
    return;
  }
  success(res, serializeTariff(tariff));
}

// ─── POST /api/tariffs ───────────────────────────────────────────────────────
export async function create(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (!requireAdmin(req, res)) return;

  const body = req.body as {
    name?: unknown;
    description?: unknown;
    basePrice?: unknown;
    monthCount?: unknown;
    startMonth?: unknown;
    discounts?: unknown;
    smsEnabled?: unknown;
    isActive?: unknown;
    sortOrder?: unknown;
  };

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    error(res, "Tarif nomi kiritilishi shart", 400);
    return;
  }

  let basePrice: bigint;
  try {
    const raw = body.basePrice;
    basePrice = BigInt(
      typeof raw === "string" ? raw : Math.floor(Number(raw) || 0)
    );
  } catch {
    error(res, "basePrice yaroqsiz", 400);
    return;
  }
  if (basePrice < BigInt(0)) {
    error(res, "basePrice manfiy bo'lmasligi kerak", 400);
    return;
  }

  const monthCount = Math.max(1, Math.floor(Number(body.monthCount) || 1));
  const startMonth = Math.max(1, Math.floor(Number(body.startMonth) || 1));
  if (startMonth > monthCount) {
    error(res, "startMonth monthCount'dan oshmasligi kerak", 400);
    return;
  }

  const discounts = sanitizeDiscounts(body.discounts);
  const smsEnabled = body.smsEnabled === undefined ? true : Boolean(body.smsEnabled);
  const isActive = body.isActive === undefined ? true : Boolean(body.isActive);
  const sortOrder = Math.max(0, Math.floor(Number(body.sortOrder) || 0));

  const tariff = await prisma.courseTariff.create({
    data: {
      companyId: req.companyId,
      name,
      description:
        typeof body.description === "string" && body.description.trim()
          ? body.description.trim()
          : null,
      basePrice,
      monthCount,
      startMonth,
      discounts: discounts as unknown as object,
      smsEnabled,
      isActive,
      sortOrder,
    },
  });
  success(res, serializeTariff(tariff), 201);
}

// ─── PUT /api/tariffs/:id ────────────────────────────────────────────────────
export async function update(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (!requireAdmin(req, res)) return;

  const existing = await prisma.courseTariff.findFirst({
    where: { id: req.params.id, companyId: req.companyId },
  });
  if (!existing) {
    error(res, "Tarif topilmadi", 404);
    return;
  }

  const body = req.body as {
    name?: unknown;
    description?: unknown;
    basePrice?: unknown;
    monthCount?: unknown;
    startMonth?: unknown;
    discounts?: unknown;
    smsEnabled?: unknown;
    isActive?: unknown;
    sortOrder?: unknown;
  };

  const data: Record<string, unknown> = {};

  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      error(res, "Tarif nomi bo'sh bo'la olmaydi", 400);
      return;
    }
    data.name = name;
  }
  if (body.description !== undefined) {
    data.description =
      typeof body.description === "string" && body.description.trim()
        ? body.description.trim()
        : null;
  }
  if (body.basePrice !== undefined) {
    try {
      const raw = body.basePrice;
      const big = BigInt(
        typeof raw === "string" ? raw : Math.floor(Number(raw) || 0)
      );
      if (big < BigInt(0)) {
        error(res, "basePrice manfiy bo'lmasligi kerak", 400);
        return;
      }
      data.basePrice = big;
    } catch {
      error(res, "basePrice yaroqsiz", 400);
      return;
    }
  }
  if (body.monthCount !== undefined) {
    data.monthCount = Math.max(1, Math.floor(Number(body.monthCount) || 1));
  }
  if (body.startMonth !== undefined) {
    data.startMonth = Math.max(1, Math.floor(Number(body.startMonth) || 1));
  }
  // monthCount va startMonth bog'liq tekshiruv
  const finalMonth =
    (data.monthCount as number | undefined) ?? existing.monthCount;
  const finalStart =
    (data.startMonth as number | undefined) ?? existing.startMonth;
  if (finalStart > finalMonth) {
    error(res, "startMonth monthCount'dan oshmasligi kerak", 400);
    return;
  }

  if (body.discounts !== undefined) {
    data.discounts = sanitizeDiscounts(body.discounts) as unknown as object;
  }
  if (body.smsEnabled !== undefined) {
    data.smsEnabled = Boolean(body.smsEnabled);
  }
  if (body.isActive !== undefined) {
    data.isActive = Boolean(body.isActive);
  }
  if (body.sortOrder !== undefined) {
    data.sortOrder = Math.max(0, Math.floor(Number(body.sortOrder) || 0));
  }

  const updated = await prisma.courseTariff.update({
    where: { id: req.params.id },
    data,
  });
  success(res, serializeTariff(updated));
}

// ─── DELETE /api/tariffs/:id (soft) ──────────────────────────────────────────
export async function remove(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (!requireAdmin(req, res)) return;

  const existing = await prisma.courseTariff.findFirst({
    where: { id: req.params.id, companyId: req.companyId },
  });
  if (!existing) {
    error(res, "Tarif topilmadi", 404);
    return;
  }
  await prisma.courseTariff.update({
    where: { id: req.params.id },
    data: { isActive: false },
  });
  success(res, { message: "Tarif arxivlandi", id: req.params.id });
}

// ─── POST /api/tariffs/:id/calculate ─────────────────────────────────────────
/**
 * Chegirma logikasini hisoblab, yakuniy narxni qaytaradi.
 *
 * Body: { activeConditions?: string[] }  — mavjud chegirma shartlari ro'yxati
 *   (masalan: ["register_today"])
 *
 * Response:
 *   {
 *     basePrice: "2200000",
 *     finalPrice: "0",                 // chegirmalardan keyin
 *     totalDiscount: "2200000",        // umumiy chegirma summasi
 *     appliedDiscounts: [{ name, type, value, applied: number }],
 *     // Trayek (qaysi oylarda kurs faol bo'ladi)
 *     trajectory: { startMonth, endMonth, monthCount }
 *   }
 */
export async function calculate(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }

  const tariff = await prisma.courseTariff.findFirst({
    where: { id: req.params.id, companyId: req.companyId, isActive: true },
  });
  if (!tariff) {
    error(res, "Tarif topilmadi yoki faol emas", 404);
    return;
  }

  const body = req.body as { activeConditions?: unknown };
  const activeConditions = new Set<string>(
    Array.isArray(body.activeConditions)
      ? body.activeConditions
          .filter((c): c is string => typeof c === "string")
          .map((c) => c.trim())
      : []
  );

  const discounts = Array.isArray(tariff.discounts)
    ? (tariff.discounts as unknown as TariffDiscount[])
    : [];

  const base = tariff.basePrice;
  let current = base;
  const applied: Array<{
    name: string;
    type: "percent" | "fixed";
    value: number;
    applied: string; // bigint string sifatida
    condition?: string;
  }> = [];

  for (const d of discounts) {
    // Agar condition bo'lsa va aktivlar ichida bo'lmasa — o'tkazib yuboramiz
    if (d.condition && d.condition.startsWith("register_today")) {
      // "register_today" — frontend yuboradi
      if (!activeConditions.has("register_today")) continue;
    } else if (d.condition && d.condition.startsWith("period:")) {
      // "period:2026-09-01..2026-09-30" — bugungi sana shu davrda bo'lsa
      const rangeStr = d.condition.slice(7);
      const [fromStr, toStr] = rangeStr.split("..");
      if (fromStr && toStr) {
        const from = new Date(fromStr);
        const to = new Date(toStr);
        const now = new Date();
        if (now < from || now > to) continue;
      }
    } else if (d.condition) {
      // Boshqa shartlar — activeConditions'da bo'lsa qabul qilamiz
      if (!activeConditions.has(d.condition)) continue;
    }

    let amount: bigint;
    if (d.type === "percent") {
      // current * value / 100
      amount = (current * BigInt(Math.floor(d.value))) / BigInt(100);
    } else {
      amount = BigInt(Math.floor(d.value));
    }
    if (amount > current) amount = current;
    current -= amount;
    applied.push({
      name: d.name,
      type: d.type,
      value: d.value,
      applied: amount.toString(),
      ...(d.condition ? { condition: d.condition } : {}),
    });
  }

  const totalDiscount = base - current;

  success(res, {
    tariffId: tariff.id,
    tariffName: tariff.name,
    basePrice: base.toString(),
    finalPrice: current.toString(),
    totalDiscount: totalDiscount.toString(),
    appliedDiscounts: applied,
    trajectory: {
      startMonth: tariff.startMonth,
      endMonth: tariff.startMonth + tariff.monthCount - 1,
      monthCount: tariff.monthCount,
    },
    smsEnabled: tariff.smsEnabled,
  });
}
