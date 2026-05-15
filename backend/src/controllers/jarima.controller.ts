// ─────────────────────────────────────────────────────────────────────────────
// EDIT-014 — Jarima (kech qolish/kelmaslik) controller.
//
// Endpointlar:
//   GET  /api/jarima/today        — bugungi jarimalar (kompaniya scope)
//   GET  /api/jarima/by-date?date=YYYY-MM-DD  — istalgan kun
//   GET  /api/jarima/manager/:id  — menejer tarixi (so'nggi N kun)
//   GET  /api/jarima/rules        — kompaniyaning jarima qoidasi
//   PUT  /api/jarima/rules        — admin sozlaydi
//   POST /api/jarima/mark-paid/:id — admin to'langan deb belgilaydi
//   POST /api/jarima/recompute    — admin shu kun uchun qayta hisoblash
// ─────────────────────────────────────────────────────────────────────────────
import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";
import {
  calculateDailyPenalties,
  computeManagerPenaltyForDay,
  getTashkentDayStartUtc,
} from "../services/jarima-calculator";

/**
 * "YYYY-MM-DD" string'ni Toshkent kun boshini UTC'da qaytaradi.
 * Format noto'g'ri bo'lsa null.
 */
function parseDateParam(raw: unknown): Date | null {
  if (!raw || typeof raw !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  // Toshkent kun boshi UTC'da: Date.UTC(...) - 5 soat.
  const ts = Date.UTC(year, month, day, 0, 0, 0, 0) - 5 * 60 * 60 * 1000;
  return new Date(ts);
}

/**
 * GET /api/jarima/today
 * Bugungi (Toshkent) jarimalar kompaniya bo'yicha.
 */
export async function getTodayJarimalar(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }

  const today = getTashkentDayStartUtc(new Date());

  // Faqat shu kompaniyaning menejerlari uchun yozuvlar
  const records = await prisma.jarimaRecord.findMany({
    where: {
      date: today,
      manager: { companyId: req.companyId },
    },
    include: {
      manager: { select: { id: true, name: true, photoUrl: true } },
    },
    orderBy: { amount: "desc" },
  });

  const totalAmount = records.reduce((sum, r) => sum + r.amount, 0);
  const totalUnpaid = records
    .filter((r) => !r.paid)
    .reduce((sum, r) => sum + r.amount, 0);

  success(res, {
    date: today.toISOString(),
    totalAmount,
    totalUnpaid,
    records: records.map((r) => ({
      id: r.id,
      managerId: r.managerId,
      managerName: r.manager?.name || "—",
      managerPhotoUrl: r.manager?.photoUrl || null,
      delayMin: r.delayMin,
      amount: r.amount,
      reason: r.reason,
      paid: r.paid,
      paidAt: r.paidAt,
      createdAt: r.createdAt,
    })),
  });
}

/**
 * GET /api/jarima/by-date?date=YYYY-MM-DD
 * Berilgan kun uchun jarimalar.
 */
export async function getJarimalarByDate(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  const date = parseDateParam(req.query.date);
  if (!date) {
    error(res, "date parametri YYYY-MM-DD formatida bo'lishi kerak", 400);
    return;
  }

  const records = await prisma.jarimaRecord.findMany({
    where: {
      date,
      manager: { companyId: req.companyId },
    },
    include: {
      manager: { select: { id: true, name: true, photoUrl: true } },
    },
    orderBy: { amount: "desc" },
  });

  const totalAmount = records.reduce((sum, r) => sum + r.amount, 0);
  const totalUnpaid = records
    .filter((r) => !r.paid)
    .reduce((sum, r) => sum + r.amount, 0);

  success(res, {
    date: date.toISOString(),
    totalAmount,
    totalUnpaid,
    records: records.map((r) => ({
      id: r.id,
      managerId: r.managerId,
      managerName: r.manager?.name || "—",
      managerPhotoUrl: r.manager?.photoUrl || null,
      delayMin: r.delayMin,
      amount: r.amount,
      reason: r.reason,
      paid: r.paid,
      paidAt: r.paidAt,
      createdAt: r.createdAt,
    })),
  });
}

/**
 * GET /api/jarima/manager/:id?days=30
 * Menejer tarixi — so'nggi N kun (default 30).
 * Menejer faqat o'zini ko'ra oladi; admin/ROP — barchasi.
 */
export async function getManagerJarimaHistory(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  const targetId = req.params.id;
  if (!targetId) {
    error(res, "Manager ID kerak", 400);
    return;
  }

  // Manager faqat o'zini ko'ra oladi
  if (req.userRole === "manager" && req.managerId !== targetId) {
    error(res, "Faqat o'z tarixingizni ko'rishingiz mumkin", 403);
    return;
  }

  // Manager kompaniya tegishliligini tekshirish (cross-company himoyasi)
  const manager = await prisma.manager.findFirst({
    where: { id: targetId, companyId: req.companyId },
    select: { id: true, name: true, photoUrl: true },
  });
  if (!manager) {
    error(res, "Menejer topilmadi", 404);
    return;
  }

  const days = Math.max(1, Math.min(180, Number(req.query.days) || 30));
  const from = new Date();
  from.setUTCDate(from.getUTCDate() - days);

  const records = await prisma.jarimaRecord.findMany({
    where: { managerId: targetId, date: { gte: from } },
    orderBy: { date: "desc" },
  });

  const totalAmount = records.reduce((sum, r) => sum + r.amount, 0);
  const totalPaid = records.filter((r) => r.paid).reduce((sum, r) => sum + r.amount, 0);
  const totalUnpaid = totalAmount - totalPaid;
  const absentDays = records.filter((r) => r.delayMin === null).length;

  success(res, {
    manager,
    days,
    totalAmount,
    totalPaid,
    totalUnpaid,
    absentDays,
    records: records.map((r) => ({
      id: r.id,
      date: r.date,
      delayMin: r.delayMin,
      amount: r.amount,
      reason: r.reason,
      paid: r.paid,
      paidAt: r.paidAt,
    })),
  });
}

/**
 * GET /api/jarima/rules
 * Kompaniyaning joriy jarima qoidasi (yo'q bo'lsa null).
 */
export async function getJarimaRules(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  const rule = await prisma.jarimaRule.findUnique({
    where: { companyId: req.companyId },
  });
  success(res, rule);
}

/**
 * PUT /api/jarima/rules
 * Admin (company role) jarima qoidalarini saqlaydi (upsert).
 * Body: { delayThresholdMin?, ratePerMin?, absenceFee?, workStartTime?, isActive? }
 */
export async function setJarimaRules(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (req.userRole !== "company") {
    error(res, "Faqat kompaniya admini sozlaydi", 403);
    return;
  }

  const {
    delayThresholdMin,
    ratePerMin,
    absenceFee,
    workStartTime,
    isActive,
  } = req.body as {
    delayThresholdMin?: number;
    ratePerMin?: number;
    absenceFee?: number | null;
    workStartTime?: string;
    isActive?: boolean;
  };

  // Validatsiya
  if (workStartTime !== undefined && !/^\d{1,2}:\d{2}$/.test(workStartTime)) {
    error(res, "workStartTime HH:MM formatida bo'lishi kerak", 400);
    return;
  }
  if (delayThresholdMin !== undefined && (delayThresholdMin < 0 || delayThresholdMin > 240)) {
    error(res, "delayThresholdMin 0-240 oralig'ida bo'lishi kerak", 400);
    return;
  }
  if (ratePerMin !== undefined && (ratePerMin < 0 || ratePerMin > 1_000_000)) {
    error(res, "ratePerMin 0-1000000 oralig'ida bo'lishi kerak", 400);
    return;
  }
  if (
    absenceFee !== undefined &&
    absenceFee !== null &&
    (absenceFee < 0 || absenceFee > 10_000_000)
  ) {
    error(res, "absenceFee 0-10000000 oralig'ida bo'lishi kerak", 400);
    return;
  }

  const rule = await prisma.jarimaRule.upsert({
    where: { companyId: req.companyId },
    create: {
      companyId: req.companyId,
      delayThresholdMin: delayThresholdMin ?? 15,
      ratePerMin: ratePerMin ?? 5000,
      absenceFee: absenceFee ?? 50000,
      workStartTime: workStartTime ?? "09:00",
      isActive: isActive ?? true,
    },
    update: {
      ...(delayThresholdMin !== undefined && { delayThresholdMin }),
      ...(ratePerMin !== undefined && { ratePerMin }),
      ...(absenceFee !== undefined && { absenceFee }),
      ...(workStartTime !== undefined && { workStartTime }),
      ...(isActive !== undefined && { isActive }),
    },
  });

  success(res, rule);
}

/**
 * POST /api/jarima/mark-paid/:id
 * Admin to'langan deb belgilaydi (yoki bekor qiladi).
 * Body: { paid: boolean }
 */
export async function markJarimaPaid(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (req.userRole !== "company") {
    error(res, "Faqat kompaniya admini belgilashi mumkin", 403);
    return;
  }

  const id = req.params.id;
  const paid = !!(req.body?.paid ?? true);

  // Cross-company himoyasi
  const record = await prisma.jarimaRecord.findFirst({
    where: { id, manager: { companyId: req.companyId } },
  });
  if (!record) {
    error(res, "Jarima yozuvi topilmadi", 404);
    return;
  }

  const updated = await prisma.jarimaRecord.update({
    where: { id },
    data: {
      paid,
      paidAt: paid ? new Date() : null,
    },
  });

  success(res, updated);
}

/**
 * POST /api/jarima/recompute
 * Admin shu kun (yoki body.date) uchun barcha jarimalarni qayta hisoblaydi.
 * Body: { date?: "YYYY-MM-DD" }
 */
export async function recomputeJarimalar(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (req.userRole !== "company") {
    error(res, "Faqat kompaniya admini ishga tushira oladi", 403);
    return;
  }

  const dateRaw = req.body?.date;
  const date = dateRaw ? parseDateParam(dateRaw) : new Date();
  if (dateRaw && !date) {
    error(res, "date YYYY-MM-DD formatida bo'lishi kerak", 400);
    return;
  }

  // Kompaniya scope'ida qayta hisoblash (faqat shu kompaniya managers)
  const rule = await prisma.jarimaRule.findUnique({
    where: { companyId: req.companyId },
  });
  if (!rule || !rule.isActive) {
    error(res, "Jarima qoidalari sozlanmagan yoki o'chirilgan", 400);
    return;
  }

  const managers = await prisma.manager.findMany({
    where: { companyId: req.companyId, isActive: true, role: "sotuvchi" },
    select: { id: true },
  });

  let processed = 0;
  for (const m of managers) {
    try {
      await computeManagerPenaltyForDay({
        managerId: m.id,
        companyId: req.companyId,
        date: date ?? new Date(),
        rule: {
          delayThresholdMin: rule.delayThresholdMin,
          ratePerMin: rule.ratePerMin,
          absenceFee: rule.absenceFee,
          workStartTime: rule.workStartTime,
        },
      });
      processed++;
    } catch (err) {
      console.error(`[jarima/recompute] ${m.id}:`, (err as Error).message);
    }
  }

  success(res, { processed, date: (date ?? new Date()).toISOString() });
}

/**
 * Admin uchun: barcha kompaniyalar bo'yicha bugungi cron qo'lda ishga tushirish.
 * GET /api/jarima/run-cron — debug uchun ishlatiladi, lekin auth talab qilinadi.
 */
export async function runJarimaCron(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (req.userRole !== "company") {
    error(res, "Faqat kompaniya admini", 403);
    return;
  }
  const result = await calculateDailyPenalties(new Date());
  success(res, result);
}
