import type { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";

const TZ_OFFSET_HOURS = 5; // Tashkent

const tashkentStartOfDay = (y: number, m: number, d: number): Date =>
  new Date(Date.UTC(y, m - 1, d, -TZ_OFFSET_HOURS, 0, 0));
const tashkentEndOfDay = (y: number, m: number, d: number): Date =>
  new Date(Date.UTC(y, m - 1, d, 23 - TZ_OFFSET_HOURS, 59, 59, 999));

const nowInTashkent = (): Date =>
  new Date(Date.now() + TZ_OFFSET_HOURS * 3600 * 1000);

const parsePeriod = (
  period: string,
  dateFrom?: string,
  dateTo?: string,
): { gte: Date; lte: Date } => {
  const t = nowInTashkent();
  const y = t.getUTCFullYear();
  const m = t.getUTCMonth() + 1;
  const d = t.getUTCDate();

  if (period === "today") {
    return { gte: tashkentStartOfDay(y, m, d), lte: tashkentEndOfDay(y, m, d) };
  }
  if (period === "week") {
    const day = t.getUTCDay();
    const diff = day === 0 ? 6 : day - 1;
    const monday = new Date(Date.UTC(y, m - 1, d - diff));
    return {
      gte: tashkentStartOfDay(
        monday.getUTCFullYear(),
        monday.getUTCMonth() + 1,
        monday.getUTCDate(),
      ),
      lte: tashkentEndOfDay(y, m, d),
    };
  }
  if (period === "lastmonth") {
    const last = new Date(Date.UTC(y, m - 2, 1));
    const yy = last.getUTCFullYear();
    const mm = last.getUTCMonth() + 1;
    const lastDay = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    return {
      gte: tashkentStartOfDay(yy, mm, 1),
      lte: tashkentEndOfDay(yy, mm, lastDay),
    };
  }
  if (period === "custom" && dateFrom && dateTo) {
    const [y1, m1, d1] = dateFrom.split("-").map(Number);
    const [y2, m2, d2] = dateTo.split("-").map(Number);
    return {
      gte: tashkentStartOfDay(y1, m1, d1),
      lte: tashkentEndOfDay(y2, m2, d2),
    };
  }
  // default: month
  return { gte: tashkentStartOfDay(y, m, 1), lte: tashkentEndOfDay(y, m, d) };
};

// GET /costs/overview?period=today|week|month|lastmonth|custom&dateFrom&dateTo
export const getCostsOverview = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const companyId = req.companyId!;
    const period = (req.query.period as string) || "month";
    const dateFrom = req.query.dateFrom as string | undefined;
    const dateTo = req.query.dateTo as string | undefined;
    const range = parsePeriod(period, dateFrom, dateTo);

    const costs = await prisma.audioCost.findMany({
      where: { companyId, createdAt: { gte: range.gte, lte: range.lte } },
      select: {
        sttMode: true,
        sttCostUsd: true,
        sttDurationSec: true,
        flashMode: true,
        flashCostUsd: true,
        flashInputTokens: true,
        flashOutputTokens: true,
        proMode: true,
        proCostUsd: true,
        proInputTokens: true,
        proOutputTokens: true,
        totalCostUsd: true,
        createdAt: true,
      },
    });

    let sttBatch = 0, sttOnline = 0;
    let flashBatch = 0, flashOnline = 0;
    let proBatch = 0, proOnline = 0;
    let sttSec = 0;
    let flashInTok = 0, flashOutTok = 0;
    let proInTok = 0, proOutTok = 0;

    for (const c of costs) {
      if (c.sttCostUsd) {
        if (c.sttMode === "online") sttOnline += c.sttCostUsd;
        else sttBatch += c.sttCostUsd;
        sttSec += c.sttDurationSec || 0;
      }
      if (c.flashCostUsd) {
        if (c.flashMode === "online") flashOnline += c.flashCostUsd;
        else flashBatch += c.flashCostUsd;
        flashInTok += c.flashInputTokens || 0;
        flashOutTok += c.flashOutputTokens || 0;
      }
      if (c.proCostUsd) {
        if (c.proMode === "online") proOnline += c.proCostUsd;
        else proBatch += c.proCostUsd;
        proInTok += c.proInputTokens || 0;
        proOutTok += c.proOutputTokens || 0;
      }
    }

    const total = sttBatch + sttOnline + flashBatch + flashOnline + proBatch + proOnline;

    // Daily trend
    const dayMap = new Map<string, number>();
    for (const c of costs) {
      const d = new Date(c.createdAt.getTime() + TZ_OFFSET_HOURS * 3600 * 1000);
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
      dayMap.set(key, (dayMap.get(key) || 0) + (c.totalCostUsd || 0));
    }
    const trend = Array.from(dayMap.entries())
      .map(([date, usd]) => ({ date, usd: Math.round(usd * 1000) / 1000 }))
      .sort((a, b) => a.date.localeCompare(b.date));

    success(res, {
      period: { from: range.gte.toISOString(), to: range.lte.toISOString() },
      total: Math.round(total * 1000) / 1000,
      breakdown: {
        stt: {
          batch: Math.round(sttBatch * 1000) / 1000,
          online: Math.round(sttOnline * 1000) / 1000,
          totalSec: sttSec,
          totalHr: Math.round((sttSec / 3600) * 10) / 10,
        },
        flash: {
          batch: Math.round(flashBatch * 1000) / 1000,
          online: Math.round(flashOnline * 1000) / 1000,
          inputTokens: flashInTok,
          outputTokens: flashOutTok,
        },
        pro: {
          batch: Math.round(proBatch * 1000) / 1000,
          online: Math.round(proOnline * 1000) / 1000,
          inputTokens: proInTok,
          outputTokens: proOutTok,
        },
      },
      trend,
      auditCount: costs.length,
    });
  } catch (err) {
    console.error("getCostsOverview error:", err);
    error(res, "Xarajat statistikasini olishda xatolik");
  }
};
