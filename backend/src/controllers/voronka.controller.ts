import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";

// Known pipelines that should always appear even without audio
const KNOWN_PIPELINES = ["Воронка", "VSL", "Retention", "Zebo", "Bexruz Test"];

// In-memory archive store (persists per process lifetime; replace with DB table if needed)
const archivedVoronkas: Map<string, Date> = new Map();

const getActiveManagerIds = async (companyId: string): Promise<string[]> => {
  const activeManagers = await prisma.manager.findMany({
    where: { companyId, isActive: true },
    select: { id: true },
  });
  return activeManagers.map((m) => m.id);
};

const getDateRange = (period: string, dateFrom?: string, dateTo?: string): { gte?: Date; lte?: Date } | null => {
  const now = new Date();

  switch (period) {
    case "today": {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return { gte: start };
    }
    case "yesterday": {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return { gte: start, lte: end };
    }
    case "week": {
      const day = now.getDay();
      const diff = day === 0 ? 6 : day - 1;
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diff);
      return { gte: start };
    }
    case "month": {
      // Joriy oy 1-sanasidan boshlanadi — har oy boshida nol dan boshlanadi
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { gte: start };
    }
    case "quarter": {
      const qStart = Math.floor(now.getMonth() / 3) * 3;
      const start = new Date(now.getFullYear(), qStart, 1);
      return { gte: start };
    }
    case "year": {
      const start = new Date(now.getFullYear(), 0, 1);
      return { gte: start };
    }
    case "custom": {
      const range: { gte?: Date; lte?: Date } = {};
      if (dateFrom) range.gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        range.lte = end;
      }
      return Object.keys(range).length > 0 ? range : null;
    }
    default:
      return null;
  }
};

const buildWhere = async (req: Request, pipelineName?: string) => {
  const period = (req.query.period as string) || "month";
  const dateFrom = req.query.dateFrom as string | undefined;
  const dateTo = req.query.dateTo as string | undefined;
  const managerId = req.query.managerId as string;

  const activeIds = await getActiveManagerIds(req.companyId!);

  const where: Record<string, unknown> = {
    companyId: req.companyId,
    managerId: { in: activeIds },
  };

  const dateRange = getDateRange(period, dateFrom, dateTo);
  if (dateRange) where.createdAt = dateRange;
  if (managerId && managerId !== "all") where.managerId = managerId;

  const category = req.query.category as string;
  if (category) where.category = category;

  if (pipelineName) where.pipelineName = pipelineName;

  return where;
};

// GET /voronka — List all pipelines with stats
export const getAll = async (req: Request, res: Response): Promise<void> => {
  try {
    const showArchived = req.query.showArchived === "true";
    const activeIds = await getActiveManagerIds(req.companyId!);

    const period = (req.query.period as string) || "month";
    const dateFrom = req.query.dateFrom as string | undefined;
    const dateTo = req.query.dateTo as string | undefined;
    const dateRange = getDateRange(period, dateFrom, dateTo);

    const managerId = req.query.managerId as string | undefined;
    const sourceIds = req.query.sourceIds as string | undefined;

    const sourceIdList = sourceIds
      ? sourceIds.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

    // Manager filter — single manager bo'lsa shu, bo'lmasa hamma aktiv
    const managerFilter =
      managerId && managerId !== "all"
        ? managerId
        : undefined;

    // (1) Qo'ng'iroqlar statistikasi — createdAt (sync vaqti) bo'yicha filtr
    const callsWhere: Record<string, unknown> = {
      companyId: req.companyId,
      managerId: managerFilter || { in: activeIds },
      pipelineName: { not: null },
    };
    if (dateRange) callsWhere.createdAt = dateRange;
    if (sourceIdList.length > 0) callsWhere.sourceId = { in: sourceIdList };

    const audioFiles = await prisma.audioFile.findMany({
      where: callsWhere,
      include: { analysis: { select: { overallScore: true } } },
    });

    // (2) Sotuvlar — saleClosedAt (AmoCRM closed_at) bo'yicha filtr, distinct leadId
    // Bu AmoCRM bilan bir xil — "Дата платежа" filter
    // MUHIM: saleResponsibleManagerId ishlatiladi (faqat aktiv managerlar sotuvini sanash uchun)
    const salesWhere: Record<string, unknown> = {
      companyId: req.companyId,
      saleResponsibleManagerId: managerFilter || { in: activeIds },
      pipelineName: { not: null },
      isSale: true,
      leadId: { not: null },
    };
    if (dateRange) salesWhere.saleClosedAt = dateRange;
    if (sourceIdList.length > 0) salesWhere.sourceId = { in: sourceIdList };

    const salesLeads = await prisma.audioFile.findMany({
      where: salesWhere,
      select: { leadId: true, pipelineName: true, saleAmount: true },
      distinct: ["leadId"],
    });

    // Sotuvlarni pipeline'lar bo'yicha guruhlash
    const salesByPipeline: Record<string, { count: number; amount: number }> = {};
    for (const s of salesLeads) {
      const name = s.pipelineName || "";
      if (!name) continue;
      if (!salesByPipeline[name]) salesByPipeline[name] = { count: 0, amount: 0 };
      salesByPipeline[name].count++;
      salesByPipeline[name].amount += s.saleAmount || 0;
    }

    // Pipeline'lar bo'yicha qo'ng'iroqlarni guruhlash
    const pipelineMap: Record<string, typeof audioFiles> = {};
    for (const file of audioFiles) {
      const name = (file as Record<string, unknown>).pipelineName as string;
      if (!name) continue;
      if (!pipelineMap[name]) pipelineMap[name] = [];
      pipelineMap[name].push(file);
    }

    // Known pipelines
    for (const knownName of KNOWN_PIPELINES) {
      if (!pipelineMap[knownName]) pipelineMap[knownName] = [];
    }
    // Sotuvdagi pipelines ham bo'lishi kerak (qo'ng'iroqsiz sotuvlar)
    for (const pname of Object.keys(salesByPipeline)) {
      if (!pipelineMap[pname]) pipelineMap[pname] = [];
    }

    const pipelines = Object.entries(pipelineMap).map(([name, files]) => {
      const totalCalls = files.length;
      const analyzedCalls = files.filter((f) => f.status === "done").length;
      const birinchiQongiroq = files.filter((f) => f.category === "sotuv").length;
      const qayta = files.filter((f) => f.category === "qayta").length;
      const boshqa = files.filter((f) => f.category === "boshqa").length;

      const scores = files
        .map((f) => f.analysis?.overallScore)
        .filter((s): s is number => s !== undefined);
      const avgScore = scores.length > 0
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : 0;

      const salesStats = salesByPipeline[name] || { count: 0, amount: 0 };
      const sotuv = salesStats.count;
      const saleAmount = salesStats.amount;

      const conversionRate = totalCalls > 0
        ? Math.round((sotuv / totalCalls) * 100 * 10) / 10
        : 0;

      const isArchived = archivedVoronkas.has(name);

      return {
        name,
        totalCalls,
        analyzedCalls,
        sotuv,
        birinchiQongiroq,
        qayta,
        boshqa,
        avgScore,
        conversionRate,
        saleAmount,
        isArchived,
      };
    });

    const filtered = showArchived ? pipelines : pipelines.filter((p) => !p.isArchived);
    filtered.sort((a, b) => b.totalCalls - a.totalCalls);

    success(res, filtered);
  } catch (err) {
    console.error("Voronka getAll error:", err);
    error(res, "Voronkalar ro'yxatini olishda xatolik");
  }
};

// PUT /voronka/:name/archive — Toggle archive status
export const toggleArchive = async (req: Request, res: Response): Promise<void> => {
  try {
    const pipelineName = decodeURIComponent(req.params.name);

    if (archivedVoronkas.has(pipelineName)) {
      archivedVoronkas.delete(pipelineName);
      success(res, { name: pipelineName, isArchived: false });
    } else {
      archivedVoronkas.set(pipelineName, new Date());
      success(res, { name: pipelineName, isArchived: true });
    }
  } catch (err) {
    console.error("Voronka archive toggle error:", err);
    error(res, "Voronka arxivlashda xatolik");
  }
};

// GET /voronka/:name — Pipeline detail stats
export const getDetail = async (req: Request, res: Response): Promise<void> => {
  try {
    const pipelineName = decodeURIComponent(req.params.name);
    const where = await buildWhere(req, pipelineName);

    // Jami (barcha status)
    const allFilesCount = await prisma.audioFile.count({ where });

    // Tahlil qilingan (done)
    const audioFiles = await prisma.audioFile.findMany({
      where: { ...where, status: "done" },
      include: {
        analysis: { select: { overallScore: true } },
        manager: { select: { id: true, name: true } },
      },
    });

    const totalCalls = allFilesCount;
    const analyzedCalls = audioFiles.length;
    const scores = audioFiles
      .map((f) => f.analysis?.overallScore)
      .filter((s): s is number => s !== undefined);

    const avgScore = scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : 0;

    const topIdx = scores.indexOf(Math.max(...scores, 0));
    const topScore = topIdx >= 0
      ? { score: scores[topIdx], date: audioFiles[topIdx].createdAt.toISOString() }
      : { score: 0, date: "" };

    // Growth rate (vs previous period)
    const period = (req.query.period as string) || "month";
    const dateRange = getDateRange(period, req.query.dateFrom as string, req.query.dateTo as string);
    let growthRate = 0;
    if (dateRange?.gte) {
      const currentStart = dateRange.gte.getTime();
      const periodLength = Date.now() - currentStart;
      const prevStart = new Date(currentStart - periodLength);

      const prevFiles = await prisma.audioFile.findMany({
        where: {
          companyId: req.companyId,
          pipelineName,
          status: "done",
          createdAt: { gte: prevStart, lt: dateRange.gte },
        },
        include: { analysis: { select: { overallScore: true } } },
      });
      const prevScores = prevFiles.map((f) => f.analysis?.overallScore).filter((s): s is number => s !== undefined);
      const prevAvg = prevScores.length > 0 ? prevScores.reduce((a, b) => a + b, 0) / prevScores.length : 0;
      growthRate = prevAvg > 0 ? Math.round(((avgScore - prevAvg) / prevAvg) * 100) : 0;
    }

    // Category breakdown (done fayllar)
    const allFiles = await prisma.audioFile.findMany({
      where: { ...await buildWhere(req, pipelineName), status: "done" },
      select: { category: true, isSale: true },
    });

    // Sotuv — AmoCRM bilan bir xil, saleClosedAt filter + distinct leadId
    const salesDateRange = getDateRange(
      (req.query.period as string) || "month",
      req.query.dateFrom as string | undefined,
      req.query.dateTo as string | undefined,
    );
    const activeIdsForSales = await getActiveManagerIds(req.companyId!);
    const pipelineSalesWhere: Record<string, unknown> = {
      companyId: req.companyId,
      saleResponsibleManagerId: { in: activeIdsForSales },
      pipelineName,
      isSale: true,
      leadId: { not: null },
    };
    if (salesDateRange) pipelineSalesWhere.saleClosedAt = salesDateRange;
    const pipelineSales = await prisma.audioFile.findMany({
      where: pipelineSalesWhere,
      select: { leadId: true, saleAmount: true },
      distinct: ["leadId"],
    });
    const allSalesCount = pipelineSales.length;

    const categoryMap: Record<string, string> = {
      sotuv: "1-Qo'ng'iroq",
      qayta: "Qayta qo'ng'iroq",
      boshqa: "Boshqa",
    };
    const categoryCounts: Record<string, number> = {};
    let salesCount = 0;
    for (const file of allFiles) {
      const cat = file.category || "boshqa";
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
      if (file.isSale) salesCount++;
    }
    const categories = Object.entries(categoryCounts).map(([key, count]) => ({
      name: categoryMap[key] || key,
      count,
    }));
    categories.push({ name: "Sotuv", count: allSalesCount });

    // Manager breakdown
    const managerMap: Record<string, { id: string; name: string; calls: number; sales: number; totalScore: number; scoreCount: number }> = {};
    for (const file of audioFiles) {
      const mId = file.manager?.id || "unknown";
      const mName = file.manager?.name || "Noma'lum";
      if (!managerMap[mId]) managerMap[mId] = { id: mId, name: mName, calls: 0, sales: 0, totalScore: 0, scoreCount: 0 };
      managerMap[mId].calls++;
      if (file.isSale) managerMap[mId].sales++;
      const score = file.analysis?.overallScore;
      if (score !== undefined) {
        managerMap[mId].totalScore += score;
        managerMap[mId].scoreCount++;
      }
    }
    const managers = Object.values(managerMap)
      .map((m) => ({
        id: m.id,
        name: m.name,
        calls: m.calls,
        sales: m.sales,
        salesPercent: m.calls > 0 ? Math.round((m.sales / m.calls) * 100) : 0,
        avgScore: m.scoreCount > 0 ? Math.round(m.totalScore / m.scoreCount) : 0,
      }))
      .sort((a, b) => b.calls - a.calls);

    // Sotuv summasi — distinct leadId bo'yicha (double-count oldini olish)
    const totalSaleAmount = pipelineSales.reduce((sum, f) => sum + (f.saleAmount || 0), 0);

    const isArchived = archivedVoronkas.has(pipelineName);
    success(res, { totalCalls, analyzedCalls, avgScore, topScore, growthRate, categories, managers, totalSaleAmount, isArchived });
  } catch (err) {
    console.error("Voronka detail error:", err);
    error(res, "Voronka tafsilotlarini olishda xatolik");
  }
};

// GET /voronka/:name/criteria — Pipeline criteria stats
export const getCriteria = async (req: Request, res: Response): Promise<void> => {
  try {
    const pipelineName = decodeURIComponent(req.params.name);
    const where = await buildWhere(req, pipelineName);

    const audioFiles = await prisma.audioFile.findMany({
      where: { ...where, status: "done" },
      include: {
        analysis: { select: { criteria: true } },
        manager: { select: { id: true, name: true } },
      },
    });

    const allCriteria: Record<string, number[]> = {};
    const managerCriteria: Record<string, Record<string, number[]>> = {};

    // Eski/yangi mezon nomlarini bir bucketga moslash (dublikat yo'q)
    const normalizeCriterionKey = (name: string): string => {
      const m: Record<string, string> = {
        "Salomlashish va suhbatni boshlash": "Salomlashish",
        "Ehtiyojni aniqlash — SOPRANO texnikasi": "Ehtiyojni aniqlash",
        "Ehtiyojni aniqlash — SPIN texnikasi": "Ehtiyojni aniqlash",
        "Mahsulotni tushuntirish": "Taqdimot",
        "Mahsulot taqdimoti": "Taqdimot",
        "E'tirozlar bilan ishlash": "E'tiroz bilan ishlash",
        "Keyingi qadamga yo'naltirish": "Keyingi qadam",
        "Yakunlash": "Keyingi qadam",
        "Oldingi to‘siqni tekshirish": "Oldingi to'siqni tekshirish",
      };
      return m[name] || name;
    };

    for (const file of audioFiles) {
      const criteria = file.analysis?.criteria as Record<string, { score: number }> | null;
      if (!criteria) continue;

      for (const [rawKey, val] of Object.entries(criteria)) {
        const key = normalizeCriterionKey(rawKey);
        if (!allCriteria[key]) allCriteria[key] = [];
        allCriteria[key].push(val.score);

        const mName = file.manager?.name || "Noma'lum";
        if (!managerCriteria[mName]) managerCriteria[mName] = {};
        if (!managerCriteria[mName][key]) managerCriteria[mName][key] = [];
        managerCriteria[mName][key].push(val.score);
      }
    }

    // Kategoriyaga mos mezonlar — boshqa kategoriyaning mezonlari (AI noto'g'ri qaytargan) ko'rinmasin
    const CATEGORY_CRITERIA: Record<string, Set<string>> = {
      sotuv: new Set([
        "Salomlashish",
        "Ehtiyojni aniqlash",
        "Taqdimot",
        "E'tiroz bilan ishlash",
        "Bosim o'tkazish",
        "Kayfiyati",
        "Aktiv tinglash",
      ]),
      qayta: new Set([
        "Kontekstni eslatish",
        "E'tiroz bilan ishlash",
        "Bosim o'tkazish",
        "Kayfiyati",
        "Aktiv tinglash",
      ]),
    };
    const cat = (req.query.category as string) || "";
    const allow = CATEGORY_CRITERIA[cat];

    const teamAvg: Record<string, number> = {};
    for (const [key, scores] of Object.entries(allCriteria)) {
      if (allow && !allow.has(key)) continue;
      teamAvg[key] = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    }

    const managersAvg: Record<string, Record<string, number>> = {};
    for (const [mName, criteria] of Object.entries(managerCriteria)) {
      managersAvg[mName] = {};
      for (const [key, scores] of Object.entries(criteria)) {
        if (allow && !allow.has(key)) continue;
        managersAvg[mName][key] = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      }
    }

    success(res, { team: teamAvg, managers: managersAvg });
  } catch (err) {
    console.error("Voronka criteria error:", err);
    error(res, "Voronka mezon statistikasini olishda xatolik");
  }
};

// GET /voronka/:name/errors — Pipeline errors
export const getErrors = async (req: Request, res: Response): Promise<void> => {
  try {
    const pipelineName = decodeURIComponent(req.params.name);
    const where = await buildWhere(req, pipelineName);

    const audioFiles = await prisma.audioFile.findMany({
      where: { ...where, status: "done" },
      include: {
        analysis: { select: { errors: true } },
        manager: { select: { name: true } },
      },
    });

    const allErrors: Array<{
      type: string; description: string; timestamp: string;
      managerName: string; audioFileId: string;
    }> = [];

    for (const file of audioFiles) {
      const errors = file.analysis?.errors as Array<{ type: string; description: string; timestamp: string }> || [];
      for (const err of errors) {
        allErrors.push({
          type: err.type,
          description: err.description || "",
          timestamp: err.timestamp || "",
          managerName: file.manager?.name || "Noma'lum",
          audioFileId: file.id,
        });
      }
    }

    // Group by type
    const grouped: Record<string, typeof allErrors> = {};
    for (const err of allErrors) {
      if (!grouped[err.type]) grouped[err.type] = [];
      grouped[err.type].push(err);
    }

    const total = allErrors.length;
    const summary = Object.entries(grouped)
      .map(([type, items]) => ({
        type,
        count: items.length,
        percent: total > 0 ? Math.round((items.length / total) * 100) : 0,
        items,
      }))
      .sort((a, b) => b.count - a.count);

    // Group by manager
    const byManager: Record<string, typeof allErrors> = {};
    for (const err of allErrors) {
      if (!byManager[err.managerName]) byManager[err.managerName] = [];
      byManager[err.managerName].push(err);
    }

    const managerSummary = Object.entries(byManager)
      .map(([name, items]) => {
        const typeGroups: Record<string, typeof items> = {};
        for (const item of items) {
          if (!typeGroups[item.type]) typeGroups[item.type] = [];
          typeGroups[item.type].push(item);
        }
        return {
          managerName: name,
          total: items.length,
          types: Object.entries(typeGroups)
            .map(([type, typeItems]) => ({
              type,
              count: typeItems.length,
              percent: total > 0 ? Math.round((typeItems.length / total) * 100) : 0,
              items: typeItems,
            }))
            .sort((a, b) => b.count - a.count),
        };
      })
      .sort((a, b) => b.total - a.total);

    success(res, { total, summary, managerSummary });
  } catch (err) {
    console.error("Voronka errors error:", err);
    error(res, "Voronka xatoliklar statistikasini olishda xatolik");
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// EDIT-025 — Per-source aggregation (Voronka alohida tab)
//
// "Zapravkasidan ketadigan litlar — necha yil tushyapti, necha kam" turidagi
// savollarga javob. Har bir lid manbasi (Instagram, Telegram, Webinar, ...)
// uchun: kelgan lidlar soni, sotuv soni, sotuv summasi, konversiya, top
// pipeline va menejer.
//
// Filter: period (today/week/month/quarter/year/custom), managerId, pipelineName
// ─────────────────────────────────────────────────────────────────────────────
interface SourceAggregate {
  sourceId: string;
  sourceName: string;
  totalCalls: number;
  analyzedCalls: number;
  uniqueLeads: number;
  sotuv: number;
  saleAmount: number;
  conversionRate: number;
  avgScore: number;
  topPipeline: string | null;
  topManager: string | null;
  // Lid yo'qotish nuqtalari — sourcedan kelgan lidlarning hozirgi statusi bo'yicha
  lostCount: number;
}

export const getBySource = async (req: Request, res: Response): Promise<void> => {
  try {
    const activeIds = await getActiveManagerIds(req.companyId!);

    const period = (req.query.period as string) || "month";
    const dateFrom = req.query.dateFrom as string | undefined;
    const dateTo = req.query.dateTo as string | undefined;
    const dateRange = getDateRange(period, dateFrom, dateTo);

    const managerId = req.query.managerId as string | undefined;
    const pipelineName = req.query.pipelineName as string | undefined;
    const managerFilter = managerId && managerId !== "all" ? managerId : undefined;

    // 1) Audio fayllar — manba bo'yicha guruhlash (createdAt filter)
    const audioWhere: Record<string, unknown> = {
      companyId: req.companyId,
      managerId: managerFilter || { in: activeIds },
      sourceId: { not: null },
    };
    if (dateRange) audioWhere.createdAt = dateRange;
    if (pipelineName) audioWhere.pipelineName = pipelineName;

    const audioFiles = await prisma.audioFile.findMany({
      where: audioWhere,
      include: {
        analysis: { select: { overallScore: true } },
        manager: { select: { name: true } },
      },
    });

    // 2) Sotuvlar — saleClosedAt + distinct leadId
    const salesWhere: Record<string, unknown> = {
      companyId: req.companyId,
      saleResponsibleManagerId: managerFilter || { in: activeIds },
      sourceId: { not: null },
      isSale: true,
      leadId: { not: null },
    };
    if (dateRange) salesWhere.saleClosedAt = dateRange;
    if (pipelineName) salesWhere.pipelineName = pipelineName;

    const salesByLead = await prisma.audioFile.findMany({
      where: salesWhere,
      select: { leadId: true, sourceId: true, saleAmount: true },
      distinct: ["leadId"],
    });

    // 3) Group by source
    const aggMap: Record<string, {
      sourceId: string;
      sourceName: string;
      files: typeof audioFiles;
      sotuv: number;
      saleAmount: number;
      uniqueLeadIds: Set<number>;
      pipelineCounts: Record<string, number>;
      managerCounts: Record<string, number>;
    }> = {};

    for (const f of audioFiles) {
      const sid = f.sourceId || "unknown";
      if (!aggMap[sid]) {
        aggMap[sid] = {
          sourceId: sid,
          sourceName: f.sourceName || sid,
          files: [],
          sotuv: 0,
          saleAmount: 0,
          uniqueLeadIds: new Set(),
          pipelineCounts: {},
          managerCounts: {},
        };
      }
      aggMap[sid].files.push(f);
      if (f.leadId) aggMap[sid].uniqueLeadIds.add(f.leadId);
      if (f.pipelineName) {
        aggMap[sid].pipelineCounts[f.pipelineName] =
          (aggMap[sid].pipelineCounts[f.pipelineName] || 0) + 1;
      }
      if (f.manager?.name) {
        aggMap[sid].managerCounts[f.manager.name] =
          (aggMap[sid].managerCounts[f.manager.name] || 0) + 1;
      }
    }

    // Sotuvlarni ham qo'shamiz (audio bo'lmagan sotuvlar uchun source bor bo'lishi mumkin)
    for (const s of salesByLead) {
      const sid = s.sourceId || "unknown";
      if (!aggMap[sid]) continue; // faqat audio bilan keladigan manbalarni hisoblaymiz
      aggMap[sid].sotuv += 1;
      aggMap[sid].saleAmount += s.saleAmount || 0;
    }

    // 4) Lost — sourcedan kelgan, lekin sotuvga aylanmagan unikal lidlar
    // (closedAt = bekor qilingan yoki uzoq vaqt aloqa yo'q)
    const lostWhere: Record<string, unknown> = {
      companyId: req.companyId,
      managerId: managerFilter || { in: activeIds },
      sourceId: { not: null },
      isSale: false,
      leadId: { not: null },
    };
    if (dateRange) lostWhere.createdAt = dateRange;
    if (pipelineName) lostWhere.pipelineName = pipelineName;

    const lostLeads = await prisma.audioFile.groupBy({
      by: ["sourceId", "leadId"],
      where: lostWhere,
    });
    const lostMap: Record<string, Set<number>> = {};
    for (const l of lostLeads) {
      const sid = l.sourceId || "unknown";
      if (!lostMap[sid]) lostMap[sid] = new Set();
      if (l.leadId != null) lostMap[sid].add(l.leadId);
    }

    const results: SourceAggregate[] = Object.values(aggMap).map((agg) => {
      const scores = agg.files
        .map((f) => f.analysis?.overallScore)
        .filter((s): s is number => typeof s === "number");
      const avgScore =
        scores.length > 0
          ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
          : 0;
      const analyzedCount = agg.files.filter((f) => f.status === "done").length;

      const topPipeline = Object.entries(agg.pipelineCounts).sort(
        (a, b) => b[1] - a[1]
      )[0]?.[0] || null;
      const topManager = Object.entries(agg.managerCounts).sort(
        (a, b) => b[1] - a[1]
      )[0]?.[0] || null;

      const totalUniqueLeads = agg.uniqueLeadIds.size;
      const conversionRate =
        totalUniqueLeads > 0
          ? Math.round((agg.sotuv / totalUniqueLeads) * 100 * 10) / 10
          : 0;

      const lostCount = (lostMap[agg.sourceId]?.size || 0);

      return {
        sourceId: agg.sourceId,
        sourceName: agg.sourceName,
        totalCalls: agg.files.length,
        analyzedCalls: analyzedCount,
        uniqueLeads: totalUniqueLeads,
        sotuv: agg.sotuv,
        saleAmount: agg.saleAmount,
        conversionRate,
        avgScore,
        topPipeline,
        topManager,
        lostCount,
      };
    });

    results.sort((a, b) => b.uniqueLeads - a.uniqueLeads);

    success(res, { sources: results });
  } catch (err) {
    console.error("Voronka getBySource error:", err);
    error(res, "Manba bo'yicha statistikani olishda xatolik");
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// EDIT-028 — Pipeline yo'qotish nuqtalari (etap-by-etap)
// Har voronka etapida nechta lid yo'qolgan + qaysi sabab.
// ─────────────────────────────────────────────────────────────────────────────
export const getDropoffStages = async (req: Request, res: Response): Promise<void> => {
  try {
    const pipelineName = decodeURIComponent(req.params.name);
    const activeIds = await getActiveManagerIds(req.companyId!);

    const period = (req.query.period as string) || "month";
    const dateRange = getDateRange(
      period,
      req.query.dateFrom as string | undefined,
      req.query.dateTo as string | undefined,
    );
    const managerId = req.query.managerId as string;

    const where: Record<string, unknown> = {
      companyId: req.companyId,
      managerId: managerId && managerId !== "all" ? managerId : { in: activeIds },
      pipelineName,
      leadId: { not: null },
    };
    if (dateRange) where.createdAt = dateRange;

    // Har lid uchun oxirgi (eng yangi callDate) status
    const all = await prisma.audioFile.findMany({
      where,
      select: {
        leadId: true,
        statusName: true,
        isSale: true,
        callDate: true,
        createdAt: true,
      },
      orderBy: { callDate: "desc" },
    });

    // Group by leadId — eng oxirgi statusName olamiz
    const latestByLead: Record<number, { status: string | null; isSale: boolean }> = {};
    for (const f of all) {
      if (f.leadId == null) continue;
      if (latestByLead[f.leadId] === undefined) {
        latestByLead[f.leadId] = { status: f.statusName, isSale: f.isSale || false };
      }
    }

    // Stage counts
    const stageCounts: Record<string, { count: number; won: number }> = {};
    for (const { status, isSale } of Object.values(latestByLead)) {
      const s = status || "(noma'lum)";
      if (!stageCounts[s]) stageCounts[s] = { count: 0, won: 0 };
      stageCounts[s].count += 1;
      if (isSale) stageCounts[s].won += 1;
    }

    const stages = Object.entries(stageCounts)
      .map(([name, { count, won }]) => ({
        stage: name,
        count,
        won,
        lost: count - won,
        winRate: count > 0 ? Math.round((won / count) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const totalLeads = Object.keys(latestByLead).length;
    const totalWon = Object.values(latestByLead).filter((v) => v.isSale).length;

    success(res, {
      totalLeads,
      totalWon,
      totalLost: totalLeads - totalWon,
      stages,
    });
  } catch (err) {
    console.error("Voronka getDropoffStages error:", err);
    error(res, "Etap statistikasini olishda xatolik");
  }
};

// GET /voronka/:name/audio — Audio files for pipeline
export const getAudio = async (req: Request, res: Response): Promise<void> => {
  try {
    const pipelineName = decodeURIComponent(req.params.name);
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const skip = (page - 1) * limit;
    const { managerId, status, search } = req.query;

    const activeIds = await getActiveManagerIds(req.companyId!);

    const where: Record<string, unknown> = {
      companyId: req.companyId,
      managerId: { in: activeIds },
      pipelineName,
    };

    if (managerId) where.managerId = managerId;
    if (status) {
      where.status = status;
    } else {
      where.status = { notIn: ["no_conversation", "disconnected", "transferred"] };
    }

    if (search) {
      where.OR = [
        { fileName: { contains: search as string, mode: "insensitive" } },
        { phoneNumber: { contains: search as string } },
        { manager: { name: { contains: search as string, mode: "insensitive" } } },
      ];
    }

    const [audioFiles, total] = await Promise.all([
      prisma.audioFile.findMany({
        where,
        include: {
          manager: { select: { id: true, name: true } },
          analysis: { select: { overallScore: true, leadQuality: true, leadScore: true, errors: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.audioFile.count({ where }),
    ]);

    success(res, {
      data: audioFiles,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    console.error("Voronka audio error:", err);
    error(res, "Voronka audio fayllarini olishda xatolik");
  }
};
