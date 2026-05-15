/**
 * work-control.controller.ts — Sotuvchi ish vaqti, call duration va vizual statistikalar.
 *
 * EDIT-010 — Ish vaqti (Telegram /keldim, /ketdim — telegram.ts'da)
 * EDIT-011 — Call duration + unique mijozlar
 * EDIT-013 — O'rtacha kelish/ketish vaqti vizuali
 *
 * Endpoints:
 *   GET  /api/work-control/today                            — bugungi kel/ket per menejer
 *   GET  /api/work-control/manager/:id?from=&to=            — bir menejer tarixi
 *   GET  /api/work-control/averages?managerId=&from=&to=    — o'rtacha keldi/ketdi
 *   POST /api/work-control/check-in                         — manuel (admin)
 *   POST /api/work-control/check-out                        — manuel (admin)
 *   PUT  /api/work-control/session/:id                      — manuel tahrirlash (admin)
 *   GET  /api/work-control/summary?date=                    — kunlik jadval (ish vaqti + calls)
 */
import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";
import {
  checkIn,
  checkOut,
  getSessionsForDay,
  getSessionsRange,
  getAverages,
  getCallStats,
  todayInTashkent,
  tashkentDayBounds,
  toTashkentTime,
  toTashkentDate,
  minutesToTimeOfDay,
  minutesToHM,
  secondsToHMS,
  WORK_NORM_MINUTES,
  TASHKENT_OFFSET_MIN,
} from "../services/work-control.service";

/**
 * GET /api/work-control/today
 * Bugungi check-in/check-out per menejer + call duration jami.
 * Optional ?date=YYYY-MM-DD — boshqa kunni ko'rish (admin uchun).
 */
export const getToday = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = req.companyId;
    if (!companyId) {
      error(res, "Company kerak", 400);
      return;
    }

    const dateStr = (req.query.date as string) || todayInTashkent();
    const { startUtc, endUtc } = tashkentDayBounds(dateStr);

    const managers = await prisma.manager.findMany({
      where: { companyId, isActive: true },
      select: { id: true, name: true, email: true, role: true, photoUrl: true, customPhotoUrl: true },
      orderBy: { name: "asc" },
    });

    // Bugungi sessiyalar — bir so'rovda, keyin managerId bo'yicha guruhlab.
    const sessions = await prisma.workSession.findMany({
      where: {
        manager: { companyId },
        checkIn: { gte: startUtc, lt: endUtc },
      },
      orderBy: { checkIn: "asc" },
    });
    const sessionsByMgr = new Map<string, typeof sessions>();
    for (const s of sessions) {
      const arr = sessionsByMgr.get(s.managerId) || [];
      arr.push(s);
      sessionsByMgr.set(s.managerId, arr);
    }

    // Bugungi call statistikasi
    const callStats = await getCallStats({ companyId, fromUtc: startUtc, toUtc: endUtc });
    const callMap = new Map(callStats.map((c) => [c.managerId, c]));

    const rows = managers.map((m) => {
      const mgrSessions = sessionsByMgr.get(m.id) || [];
      const first = mgrSessions[0];
      const last = mgrSessions[mgrSessions.length - 1];
      const totalMin = mgrSessions.reduce((sum, s) => {
        if (s.totalMinutes != null) return sum + s.totalMinutes;
        if (s.checkOut) return sum + Math.round((s.checkOut.getTime() - s.checkIn.getTime()) / 60_000);
        // Ochiq sessiya — hozirgi vaqtgacha
        return sum + Math.round((Date.now() - s.checkIn.getTime()) / 60_000);
      }, 0);

      const isOpen = mgrSessions.some((s) => s.checkOut === null);
      const status = mgrSessions.length === 0
        ? "absent" // Kelmagan
        : isOpen
          ? "working" // Ishlamoqda
          : "left"; // Ketgan

      const cs = callMap.get(m.id);

      return {
        managerId: m.id,
        name: m.name,
        photoUrl: m.customPhotoUrl || m.photoUrl,
        role: m.role,
        checkInAt: first ? first.checkIn.toISOString() : null,
        checkInTime: first ? toTashkentTime(first.checkIn) : null,
        checkOutAt: last && last.checkOut ? last.checkOut.toISOString() : null,
        checkOutTime: last && last.checkOut ? toTashkentTime(last.checkOut) : null,
        workMinutes: mgrSessions.length > 0 ? totalMin : null,
        workHM: mgrSessions.length > 0 ? minutesToHM(totalMin) : null,
        normMet: mgrSessions.length > 0 && !isOpen ? totalMin >= WORK_NORM_MINUTES : null,
        normMinutes: WORK_NORM_MINUTES,
        status,
        sessionCount: mgrSessions.length,
        callDurationSec: cs?.totalDurationSec ?? 0,
        callDurationHMS: secondsToHMS(cs?.totalDurationSec ?? 0),
        callCount: cs?.totalCalls ?? 0,
        uniqueClients: cs?.uniqueClients ?? 0,
        avgPerClientSec: cs?.avgPerClientSec ?? 0,
        avgPerClientStr: secondsToHMS(cs?.avgPerClientSec ?? 0),
      };
    });

    success(res, {
      date: dateStr,
      managers: rows,
      normMinutes: WORK_NORM_MINUTES,
      normHM: minutesToHM(WORK_NORM_MINUTES),
    });
  } catch (err) {
    console.error("[work-control] getToday error:", err);
    error(res, "Bugungi ma'lumotni olishda xatolik");
  }
};

/**
 * GET /api/work-control/manager/:id?from=YYYY-MM-DD&to=YYYY-MM-DD
 * Bir menejer uchun tarix (per-kun ro'yxat).
 */
export const getManagerHistory = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = req.companyId;
    const managerId = req.params.id;
    if (!companyId || !managerId) {
      error(res, "Parametr kerak", 400);
      return;
    }
    // Manager kompaniyaga tegishli ekanini tekshiramiz
    const manager = await prisma.manager.findFirst({
      where: { id: managerId, companyId },
      select: { id: true, name: true, photoUrl: true, customPhotoUrl: true },
    });
    if (!manager) {
      error(res, "Manager topilmadi", 404);
      return;
    }

    const fromStr = (req.query.from as string) || undefined;
    const toStr = (req.query.to as string) || undefined;
    const today = todayInTashkent();
    const fromBounds = tashkentDayBounds(fromStr || today);
    // "to" param exclusive bo'lmagani uchun +1 kun qo'shamiz
    let toBounds;
    if (toStr) {
      const tb = tashkentDayBounds(toStr);
      toBounds = { startUtc: tb.startUtc, endUtc: tb.endUtc };
    } else {
      toBounds = tashkentDayBounds(today);
    }

    const sessions = await getSessionsRange(managerId, fromBounds.startUtc, toBounds.endUtc);

    // Per-kun guruhlash (Toshkent sanasi bo'yicha).
    const byDay = new Map<string, typeof sessions>();
    for (const s of sessions) {
      const d = toTashkentDate(s.checkIn);
      const arr = byDay.get(d) || [];
      arr.push(s);
      byDay.set(d, arr);
    }

    const days = Array.from(byDay.entries())
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([date, daySessions]) => {
        const first = daySessions[0];
        const last = daySessions[daySessions.length - 1];
        const totalMin = daySessions.reduce((sum, s) => {
          if (s.totalMinutes != null) return sum + s.totalMinutes;
          if (s.checkOut) return sum + Math.round((s.checkOut.getTime() - s.checkIn.getTime()) / 60_000);
          return sum + Math.round((Date.now() - s.checkIn.getTime()) / 60_000);
        }, 0);
        return {
          date,
          checkInTime: toTashkentTime(first.checkIn),
          checkOutTime: last.checkOut ? toTashkentTime(last.checkOut) : null,
          workMinutes: totalMin,
          workHM: minutesToHM(totalMin),
          normMet: totalMin >= WORK_NORM_MINUTES,
          sessions: daySessions.map((s) => ({
            id: s.id,
            checkInAt: s.checkIn.toISOString(),
            checkOutAt: s.checkOut?.toISOString() ?? null,
            totalMinutes: s.totalMinutes,
            source: s.source,
            note: s.note,
          })),
        };
      });

    // Call stats — shu oraliq uchun
    const callStats = await getCallStats({
      companyId,
      managerId,
      fromUtc: fromBounds.startUtc,
      toUtc: toBounds.endUtc,
    });

    success(res, {
      manager,
      from: fromStr || today,
      to: toStr || today,
      days,
      totalSessions: sessions.length,
      callStats: callStats[0] || {
        managerId,
        totalDurationSec: 0,
        totalCalls: 0,
        uniqueClients: 0,
        avgPerClientSec: 0,
      },
      normMinutes: WORK_NORM_MINUTES,
    });
  } catch (err) {
    console.error("[work-control] getManagerHistory error:", err);
    error(res, "Tarix olishda xatolik");
  }
};

/**
 * GET /api/work-control/averages?managerId=&from=&to=
 * EDIT-013 — har menejer uchun (yoki bittasi) o'rtacha kel/ket vaqt.
 * managerId yo'q bo'lsa — barcha menejerlar.
 */
export const getAveragesEndpoint = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = req.companyId;
    if (!companyId) {
      error(res, "Company kerak", 400);
      return;
    }

    const managerId = (req.query.managerId as string) || undefined;
    const fromStr = (req.query.from as string) || undefined;
    const toStr = (req.query.to as string) || undefined;

    let fromUtc: Date | undefined;
    let toUtc: Date | undefined;
    if (fromStr) fromUtc = tashkentDayBounds(fromStr).startUtc;
    if (toStr) toUtc = tashkentDayBounds(toStr).endUtc;

    if (managerId) {
      // Manager kompaniyaga tegishli ekanini tekshiramiz
      const m = await prisma.manager.findFirst({
        where: { id: managerId, companyId },
        select: { id: true, name: true, photoUrl: true, customPhotoUrl: true },
      });
      if (!m) {
        error(res, "Manager topilmadi", 404);
        return;
      }
      const avg = await getAverages(managerId, fromUtc, toUtc);
      success(res, {
        manager: m,
        ...avg,
        avgCheckInTime: minutesToTimeOfDay(avg.avgCheckInMinutes),
        avgCheckOutTime: minutesToTimeOfDay(avg.avgCheckOutMinutes),
        avgWorkHM: avg.avgWorkMinutes !== null ? minutesToHM(avg.avgWorkMinutes) : null,
        normMinutes: WORK_NORM_MINUTES,
      });
      return;
    }

    // Hammasi
    const managers = await prisma.manager.findMany({
      where: { companyId, isActive: true },
      select: { id: true, name: true, photoUrl: true, customPhotoUrl: true, role: true },
      orderBy: { name: "asc" },
    });

    const rows = await Promise.all(
      managers.map(async (m) => {
        const avg = await getAverages(m.id, fromUtc, toUtc);
        return {
          managerId: m.id,
          name: m.name,
          photoUrl: m.customPhotoUrl || m.photoUrl,
          role: m.role,
          avgCheckInMinutes: avg.avgCheckInMinutes,
          avgCheckOutMinutes: avg.avgCheckOutMinutes,
          avgWorkMinutes: avg.avgWorkMinutes,
          avgCheckInTime: minutesToTimeOfDay(avg.avgCheckInMinutes),
          avgCheckOutTime: minutesToTimeOfDay(avg.avgCheckOutMinutes),
          avgWorkHM: avg.avgWorkMinutes !== null ? minutesToHM(avg.avgWorkMinutes) : null,
          sessionCount: avg.sessionCount,
        };
      }),
    );

    success(res, { managers: rows, normMinutes: WORK_NORM_MINUTES });
  } catch (err) {
    console.error("[work-control] getAverages error:", err);
    error(res, "O'rtacha hisoblashda xatolik");
  }
};

/**
 * POST /api/work-control/check-in
 * Body: { managerId, at? (ISO string) }
 * Admin manuel /keldim. Agar at berilmasa — hozirgi vaqt.
 */
export const manualCheckIn = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = req.companyId;
    if (!companyId) {
      error(res, "Company kerak", 400);
      return;
    }
    const { managerId, at } = req.body as { managerId?: string; at?: string };
    if (!managerId) {
      error(res, "managerId kerak", 400);
      return;
    }
    const m = await prisma.manager.findFirst({
      where: { id: managerId, companyId },
      select: { id: true },
    });
    if (!m) {
      error(res, "Manager topilmadi", 404);
      return;
    }

    if (at) {
      // Manual — admin aniq vaqtni qo'lda kiritmoqda. Mavjud ochiq sessiyani yopmaymiz.
      const session = await prisma.workSession.create({
        data: {
          managerId,
          checkIn: new Date(at),
          source: "manual",
        },
      });
      success(res, { session, alreadyOpen: false });
      return;
    }

    const result = await checkIn(managerId, "manual");
    success(res, result);
  } catch (err) {
    console.error("[work-control] manualCheckIn error:", err);
    error(res, "Check-in xatolik");
  }
};

/**
 * POST /api/work-control/check-out
 * Body: { managerId, at? }
 */
export const manualCheckOut = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = req.companyId;
    if (!companyId) {
      error(res, "Company kerak", 400);
      return;
    }
    const { managerId, at } = req.body as { managerId?: string; at?: string };
    if (!managerId) {
      error(res, "managerId kerak", 400);
      return;
    }
    const m = await prisma.manager.findFirst({
      where: { id: managerId, companyId },
      select: { id: true },
    });
    if (!m) {
      error(res, "Manager topilmadi", 404);
      return;
    }

    if (at) {
      // Bugungi ochiq sessiyani topib aniq vaqt bilan yopamiz
      const today = todayInTashkent();
      const { startUtc, endUtc } = tashkentDayBounds(today);
      const open = await prisma.workSession.findFirst({
        where: { managerId, checkIn: { gte: startUtc, lt: endUtc }, checkOut: null },
        orderBy: { checkIn: "desc" },
      });
      if (!open) {
        error(res, "Ochiq sessiya topilmadi", 404);
        return;
      }
      const checkOutAt = new Date(at);
      const totalMin = Math.max(0, Math.round((checkOutAt.getTime() - open.checkIn.getTime()) / 60_000));
      const updated = await prisma.workSession.update({
        where: { id: open.id },
        data: { checkOut: checkOutAt, totalMinutes: totalMin, source: "manual" },
      });
      success(res, updated);
      return;
    }

    const updated = await checkOut(managerId);
    if (!updated) {
      error(res, "Ochiq sessiya topilmadi", 404);
      return;
    }
    success(res, updated);
  } catch (err) {
    console.error("[work-control] manualCheckOut error:", err);
    error(res, "Check-out xatolik");
  }
};

/**
 * PUT /api/work-control/session/:id
 * Body: { checkIn?, checkOut?, note? }
 * Admin tahrir.
 */
export const updateSession = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = req.companyId;
    const id = req.params.id;
    if (!companyId || !id) {
      error(res, "Parametr kerak", 400);
      return;
    }
    const existing = await prisma.workSession.findUnique({
      where: { id },
      include: { manager: { select: { companyId: true } } },
    });
    if (!existing || existing.manager.companyId !== companyId) {
      error(res, "Sessiya topilmadi", 404);
      return;
    }

    const { checkIn: ciStr, checkOut: coStr, note } = req.body as {
      checkIn?: string;
      checkOut?: string;
      note?: string | null;
    };

    const data: any = {};
    if (ciStr) data.checkIn = new Date(ciStr);
    if (coStr === null || coStr === "") {
      data.checkOut = null;
      data.totalMinutes = null;
    } else if (coStr) {
      data.checkOut = new Date(coStr);
    }
    if (note !== undefined) data.note = note;
    data.source = "manual";

    // totalMinutes ni qayta hisoblash
    const newCheckIn = (data.checkIn as Date) || existing.checkIn;
    const newCheckOut = (data.checkOut as Date | null | undefined) ?? existing.checkOut;
    if (newCheckOut) {
      data.totalMinutes = Math.max(0, Math.round((newCheckOut.getTime() - newCheckIn.getTime()) / 60_000));
    }

    const updated = await prisma.workSession.update({ where: { id }, data });
    success(res, updated);
  } catch (err) {
    console.error("[work-control] updateSession error:", err);
    error(res, "Tahrirlashda xatolik");
  }
};

/**
 * GET /api/work-control/summary?date=YYYY-MM-DD
 * Bugungi (yoki sanaga) qisqa jadval — barcha menejer uchun: kel/ket vaqt, ish vaqti,
 * call duration, calls soni, o'rtacha. Dashboard uchun.
 * Bu /today bilan deyarli teng — alias sifatida ham ishlatish mumkin.
 */
export const getSummary = async (req: Request, res: Response): Promise<void> => {
  return getToday(req, res);
};
