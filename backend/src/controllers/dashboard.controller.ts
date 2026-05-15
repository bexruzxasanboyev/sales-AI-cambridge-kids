import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";
import {
  getCallStats,
  todayInTashkent,
  tashkentDayBounds,
  toTashkentTime,
  minutesToHM,
  WORK_NORM_MINUTES,
} from "../services/work-control.service";

/**
 * Eski mezon nomlarini yangi nomlarga moslash (radar va aggregat dublikatlari yo'q).
 */
const normalizeCriterionKey = (name: string): string => {
  const map: Record<string, string> = {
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
  return map[name] || name;
};

const getDateRange = (period: string, dateFrom?: string, dateTo?: string): { gte?: Date; lte?: Date } | null => {
  const now = new Date();

  switch (period) {
    case "today": {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      return { gte: start };
    }
    case "yesterday": {
      const start = new Date();
      start.setDate(now.getDate() - 1);
      start.setHours(0, 0, 0, 0);
      const end = new Date();
      end.setHours(0, 0, 0, 0);
      return { gte: start, lte: end };
    }
    case "week": {
      const start = new Date();
      const day = start.getDay();
      const diff = day === 0 ? 6 : day - 1; // Dushanba = hafta boshi
      start.setDate(start.getDate() - diff);
      start.setHours(0, 0, 0, 0);
      return { gte: start };
    }
    case "month": {
      // Joriy oy 1-sanasidan — har oy boshida noldan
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
    case "all":
      return null;
    default:
      return null;
  }
};

const buildWhere = async (req: Request) => {
  const period = (req.query.period as string) || "month";
  const dateFrom = req.query.dateFrom as string | undefined;
  const dateTo = req.query.dateTo as string | undefined;
  const managerId = req.query.managerId as string;

  // Faqat faol menejerlar IDlarini olish
  const activeManagers = await prisma.manager.findMany({
    where: { companyId: req.companyId, isActive: true },
    select: { id: true },
  });
  const activeIds = activeManagers.map((m) => m.id);

  const where: Record<string, unknown> = {
    companyId: req.companyId,
    managerId: { in: activeIds },
  };
  const dateRange = getDateRange(period, dateFrom, dateTo);
  if (dateRange) where.createdAt = dateRange;

  const parseCsv = (v: unknown): string[] =>
    typeof v === "string" && v.trim().length > 0
      ? v.split(",").map((s) => s.trim()).filter(Boolean)
      : [];
  const managerIds = parseCsv(req.query.managerIds);
  const pipelines = parseCsv(req.query.pipelines);
  const sourceIds = parseCsv(req.query.sourceIds);

  if (managerId && managerId !== "all") where.managerId = managerId;
  else if (managerIds.length > 0) where.managerId = { in: managerIds };

  const category = req.query.category as string;
  if (category) where.category = category;

  const pipeline = req.query.pipeline as string;
  if (pipeline) where.pipelineName = pipeline;
  else if (pipelines.length > 0) where.pipelineName = { in: pipelines };

  if (sourceIds.length > 0) where.sourceId = { in: sourceIds };
  return where;
};

export const getStats = async (req: Request, res: Response): Promise<void> => {
  try {
    const where = await buildWhere(req);

    const audioFiles = await prisma.audioFile.findMany({
      where: { ...where, status: "done" },
      include: { analysis: { select: { overallScore: true } } },
    });

    const totalCalls = audioFiles.length;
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

    const durations = audioFiles.map((f) => f.duration || 0);
    const totalDuration = durations.reduce((a, b) => a + b, 0);
    const avgDuration = totalCalls > 0 ? Math.round(totalDuration / totalCalls) : 0;

    // Growth rate (vs previous period)
    const prevWhere: Record<string, unknown> = { companyId: req.companyId };
    const period = (req.query.period as string) || "month";
    const dateRange = getDateRange(period, req.query.dateFrom as string, req.query.dateTo as string);
    if (dateRange?.gte) {
      const currentStart = dateRange.gte.getTime();
      const periodLength = Date.now() - currentStart;
      const prevStart = new Date(currentStart - periodLength);
      prevWhere.createdAt = { gte: prevStart, lt: dateRange.gte };
    }
    const prevFiles = await prisma.audioFile.findMany({
      where: { ...prevWhere, status: "done" },
      include: { analysis: { select: { overallScore: true } } },
    });
    const prevScores = prevFiles.map((f) => f.analysis?.overallScore).filter((s): s is number => s !== undefined);
    const prevAvg = prevScores.length > 0 ? prevScores.reduce((a, b) => a + b, 0) / prevScores.length : 0;
    const growthRate = prevAvg > 0 ? Math.round(((avgScore - prevAvg) / prevAvg) * 100) : 0;

    // Jami sinxron qilingan qo'ng'iroqlar — faqat haqiqiy audio fayllar
    // (no_audio = sotuv-only placeholder record, qo'ng'iroq emas)
    const totalSynced = await prisma.audioFile.count({
      where: { ...where, status: { not: "no_audio" } },
    });

    // Sotuv summasi — AmoCRM bilan bir xil: saleClosedAt filter + distinct leadId
    // Excluded pipelines ham hisobga olinadi (company.excludedPipelines orqali isSale=false qilingan)
    const queryManagerId = req.query.managerId as string;
    const activeMgrIds = await prisma.manager.findMany({
      where: { companyId: req.companyId, isActive: true },
      select: { id: true },
    }).then(ms => ms.map(m => m.id));
    const salesWhere: Record<string, unknown> = {
      companyId: req.companyId,
      // Bitta menejer tanlangan bo'lsa — faqat uning sotuvlari; aks holda — hamma aktiv
      saleResponsibleManagerId:
        queryManagerId && queryManagerId !== "all"
          ? queryManagerId
          : { in: activeMgrIds },
      isSale: true,
      leadId: { not: null },
    };
    const salesDateRange = getDateRange(
      (req.query.period as string) || "month",
      req.query.dateFrom as string | undefined,
      req.query.dateTo as string | undefined,
    );
    if (salesDateRange) salesWhere.saleClosedAt = salesDateRange;
    const salesLeads = await prisma.audioFile.findMany({
      where: salesWhere,
      select: { leadId: true, saleAmount: true },
      distinct: ["leadId"],
    });
    const totalSaleAmount = salesLeads.reduce((sum, f) => sum + (f.saleAmount || 0), 0);
    const totalSales = salesLeads.length;

    success(res, { totalCalls, totalSynced, avgScore, topScore, growthRate, avgDuration, totalDuration, totalSaleAmount, totalSales });
  } catch (err) {
    console.error("Dashboard stats error:", err);
    error(res, "Statistika olishda xatolik");
  }
};

export const getCriteria = async (req: Request, res: Response): Promise<void> => {
  try {
    const where = await buildWhere(req);

    const audioFiles = await prisma.audioFile.findMany({
      where: { ...where, status: "done" },
      include: {
        analysis: { select: { criteria: true } },
        manager: { select: { id: true, name: true } },
      },
    });

    // DB dan mezon nomlarini olish — sotuv va qayta uchun alohida
    const criteriaCategories = await prisma.criteriaCategory.findMany({
      where: { companyId: req.companyId },
      include: { criteria: { select: { name: true, sortOrder: true }, orderBy: { sortOrder: "asc" } } },
    });
    // Tartiblangan nomlar — sortOrder bo'yicha
    const sotuvNames: string[] = [];
    const qaytaNames: string[] = [];
    for (const cat of criteriaCategories) {
      const names = cat.criteria.map((c) => c.name);
      if (cat.name === "Sotuv") sotuvNames.push(...names);
      else if (cat.name === "Qayta qo'ng'iroq") qaytaNames.push(...names);
    }
    const sotuvSet = new Set(sotuvNames);
    const qaytaSet = new Set(qaytaNames);

    // DB bo'sh bo'lganda tartib: AI promptdagi canonical ketma-ketlik
    const CANONICAL_SOTUV_ORDER = [
      "Salomlashish",
      "Salomlashish va suhbatni boshlash", // legacy
      "Ehtiyojni aniqlash",
      "Ehtiyojni aniqlash — SOPRANO texnikasi", // legacy
      "Taqdimot",
      "Mahsulotni tushuntirish", // legacy
      "Mahsulot taqdimoti", // legacy
      "E'tiroz bilan ishlash",
      "E'tirozlar bilan ishlash", // legacy
      "Bosim o'tkazish",
      "Kayfiyati",
      "Aktiv tinglash",
      "Keyingi qadamga yo'naltirish", // legacy
      "Yakunlash", // legacy
    ];
    const CANONICAL_QAYTA_ORDER = [
      "Kontekstni eslatish",
      "Oldingi to‘siqni tekshirish",
      "Oldingi to'siqni tekshirish",
      "Yangi sabab bilan chiqish",
      "Qaror holatini aniqlash",
      "Closing va keyingi qadamni kelishish",
      "Bosim o'tkazish",
      "Kayfiyati",
      "Aktiv tinglash",
      "Qo'shimcha ehtiyoj aniqlash", // legacy
      "Yechim taqdim etish", // legacy
      "E'tirozlar bilan ishlash", // legacy
      "Yakunlash", // legacy
    ];

    // Ba'zi eski tahlillar criteria ichiga to'liq result fieldlarini joylashtirgan
    // (errors, respect, promises, questions, winPoints, lossPoints, etc.)
    // Ular mezon emas — filtrlab tashlaymiz.
    const NON_MEZON_KEYS = new Set([
      "errors", "winPoints", "lossPoints", "objections", "objectionsList",
      "managerSpeech", "clientSpeech", "managerSpeechPercent", "clientSpeechPercent",
      "coachingInsights", "requiresFollowup", "followupReason", "followupPhrase",
      "followupDeadline", "followupCompleted", "followupSignal",
      "promises", "qualification", "respect", "leadHeatScore",
      "callStructure", "questions", "questionsData", "closeAttempts",
      "voiceOfCustomer", "intentSignals", "clientProfile", "isSale",
      "summary", "overallScore", "leadQuality", "leadScore",
      "conversationStage", "confidenceLevel", "clientEngagement", "nextSteps",
      "saleProbability", "errorTypes", "strengths", "improvements",
      "keyMoments", "redFlags", "greenFlags", "questionsAsked", "clientQuestions",
    ]);

    // Sotuv va qayta bo'yicha alohida aggregatsiya (sortOrder tartibida)
    const buildGroup = (files: typeof audioFiles, validNames: string[], canonicalOrder: string[]) => {
      const allCriteria: Record<string, number[]> = {};
      const managerCriteria: Record<string, Record<string, number[]>> = {};

      for (const file of files) {
        const criteria = file.analysis?.criteria as Record<string, { score: number }> | null;
        if (!criteria) continue;

        for (const [rawKey, val] of Object.entries(criteria)) {
          // Blacklist: Analysis schema field'lari criteria ichiga tushgan bo'lsa — e'tiborga olmaymiz
          if (NON_MEZON_KEYS.has(rawKey)) continue;
          // Faqat {score: number} shaklidagi qiymatlarni qabul qilish
          if (!val || typeof val !== "object" || typeof (val as { score?: unknown }).score !== "number") continue;
          // Eski va yangi mezon nomlari bir xil bucket'ga tushsin (dublikat yo'q)
          const key = normalizeCriterionKey(rawKey);
          if (!allCriteria[key]) allCriteria[key] = [];
          allCriteria[key].push(val.score);

          const mName = file.manager?.name || "Noma'lum";
          if (!managerCriteria[mName]) managerCriteria[mName] = {};
          if (!managerCriteria[mName][key]) managerCriteria[mName][key] = [];
          managerCriteria[mName][key].push(val.score);
        }
      }

      // Tartib: FAQAT joriy DB mezonlari (sortOrder bo'yicha).
      // Legacy nomlar normalizatorda yangisiga moslangan va bucket'ga qo'shilgan,
      // lekin joriy DB'da yo'q bo'lgan legacy-only kalitlar chiqmaydi (masalan
      // "Keyingi qadam" — eski sotuv mezoni, hozirgi 7 tada yo'q).
      const validSet = new Set(validNames);
      const orderedKeys: string[] = validNames.filter((k) => allCriteria[k]);
      // Canonical'dagi kalitlar — agar DB'da bor bo'lsa kiritiladi
      for (const k of canonicalOrder) {
        if (allCriteria[k] && validSet.has(k) && !orderedKeys.includes(k)) {
          orderedKeys.push(k);
        }
      }

      const teamAvg: Record<string, number> = {};
      for (const key of orderedKeys) {
        const scores = allCriteria[key];
        if (scores) teamAvg[key] = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      }

      const managersAvg: Record<string, Record<string, number>> = {};
      for (const [mName, criteria] of Object.entries(managerCriteria)) {
        managersAvg[mName] = {};
        for (const key of orderedKeys) {
          const scores = criteria[key];
          if (scores) managersAvg[mName][key] = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
        }
      }

      return { team: teamAvg, managers: managersAvg };
    };

    const sotuvFiles = audioFiles.filter((f) => f.category === "sotuv" || f.category === "1-qo'ng'iroq");
    const qaytaFiles = audioFiles.filter((f) => f.category === "qayta");

    const sotuv = buildGroup(sotuvFiles, sotuvNames, CANONICAL_SOTUV_ORDER);
    const qayta = buildGroup(qaytaFiles, qaytaNames, CANONICAL_QAYTA_ORDER);

    success(res, { sotuv, qayta });
  } catch (err) {
    console.error("Dashboard criteria error:", err);
    error(res, "Mezon statistikasini olishda xatolik");
  }
};

export const getErrors = async (req: Request, res: Response): Promise<void> => {
  try {
    const where = await buildWhere(req);

    const audioFiles = await prisma.audioFile.findMany({
      where: { ...where, status: "done" },
      include: {
        analysis: { select: { errors: true } },
        manager: { select: { name: true } },
      },
    });

    // Batafsil xatoliklar ro'yxati
    const allErrors: Array<{
      type: string; description: string; timestamp: string;
      managerName: string; audioFileId: string;
    }> = [];

    for (const file of audioFiles) {
      const errors = file.analysis?.errors as Array<{ type: string; description: string; timestamp: string }> || [];
      for (const err of errors) {
        allErrors.push({
          type: normalizeErrorType(err.type),
          description: err.description || "",
          timestamp: err.timestamp || "",
          managerName: file.manager?.name || "Noma'lum",
          audioFileId: file.id,
        });
      }
    }

    // Turi bo'yicha guruhlash
    const grouped: Record<string, typeof allErrors> = {};
    for (const err of allErrors) {
      if (!grouped[err.type]) grouped[err.type] = [];
      grouped[err.type].push(err);
    }

    const total = allErrors.length;
    const MAX_ITEMS_PER_TYPE = 10;
    const summary = Object.entries(grouped)
      .map(([type, items]) => ({
        type,
        count: items.length,
        percent: total > 0 ? Math.round((items.length / total) * 100) : 0,
        items: items.slice(0, MAX_ITEMS_PER_TYPE),
      }))
      .sort((a, b) => b.count - a.count);

    // Menejer bo'yicha guruhlash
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
              items: typeItems.slice(0, MAX_ITEMS_PER_TYPE),
            }))
            .sort((a, b) => b.count - a.count),
        };
      })
      .sort((a, b) => b.total - a.total);

    success(res, { total, summary, managerSummary });
  } catch (err) {
    console.error("Dashboard errors error:", err);
    error(res, "Xatoliklar statistikasini olishda xatolik");
  }
};

// E'tiroz turlarini normalizatsiya qilish — AI generatsiya qilgan 500+ variantlarni 7 ta guruhga
const OBJECTION_NORMALIZE: Array<{ canonical: string; keywords: string[] }> = [
  { canonical: "Narx", keywords: ["narx", "qimmat", "byudjet", "pul", "moliya", "arzon", "chegirma", "to'lov", "summa", "baho", "price", "mablag'", "limit", "to'lay", "bepul", "tekin"] },
  { canonical: "Vaqt", keywords: ["vaqt", "band", "keyinroq", "hozir emas", "time", "later", "jadval", "timing", "shoshil", "hozir band", "noqulay"] },
  { canonical: "Ishonch", keywords: ["ishon", "kafolat", "natija", "shubha", "guvoh", "trust", "result", "isbot", "sifat", "sinov dars", "probniy", "doubt", "samaradorlik", "onlayn formatga", "tajriba", "xavotir", "qo'rquv"] },
  { canonical: "Raqobat", keywords: ["raqobat", "boshqa kurs", "boshqa joyda", "o'qiyap", "tanla", "competitor", "alternativ", "mavjud yechim", "offlayn", "oflayn", "hozirgi yechim", "format", "boshqa variant", "boshqa taklif"] },
  { canonical: "Kerak emas", keywords: ["kerak emas", "qiziqma", "ehtiyoj", "zarurat", "not need", "reject", "rad et", "qiziqish yo'q", "o'zim udda", "o'zim o'rgan", "o'zim hal", "ariza qoldir", "noto'g'ri shaxs", "noto'g'ri odam", "noto'g'ri raqam", "xato ariza", "zayavka"] },
  { canonical: "Kechiktirish", keywords: ["kechik", "keyinga", "sur", "kutib", "postpone", "defer", "delay", "o'ylab", "maslahatlash", "stall", "cho'z", "bahona", "brush", "uydagi", "ota-ona", "dadasi", "oila", "uchinchi shaxs", "xo'jayin", "rahbar", "qaror qabul", "so'ray", "so'rash", "gaplash"] },
];

// Xatolik turlarini normalizatsiya qilish — AI generatsiya qilgan 670+ variantlarni 8 ta guruhga
const ERROR_NORMALIZE: Array<{ canonical: string; keywords: string[] }> = [
  { canonical: "Salomlashish xatosi", keywords: ["salomlash", "tanishtir", "ochilish", "opening", "boshlash", "call open", "kirish", "rapport", "aloqa o'rnat", "ismini so'ra", "ism so'ral", "shaxsiylashtir", "personal", "ism bilan", "ismi"] },
  { canonical: "Ehtiyoj aniqlanmadi", keywords: ["ehtiyoj", "needs", "soprano", "savol ber", "savollar", "qualif", "malakalas"] },
  { canonical: "Taqdimot zaif", keywords: ["taqdimot", "presentation", "mahsulot", "product", "tushuntir", "feature", "qiymat", "value", "narx"] },
  { canonical: "E'tirozga javob berilmadi", keywords: ["e'tiroz", "objection", "himoya", "bahslash", "taslim", "defensive", "argument", "konfrontat"] },
  { canonical: "Yakunlash zaif", keywords: ["yakunla", "yopish", "closing", "keyingi qadam", "next step", "yop", "sotuvni yop", "kelishuv", "cta", "chaqiriq", "sotuvni boy", "sotuv boy", "voz kech", "imkoniyat", "sotuv jarayon"] },
  { canonical: "Mijozni tinglash", keywords: ["tinglash", "monolog", "eshit", "bosim", "so'zini bo'l", "haddan tashqari", "ko'p gapir", "tingla", "overload", "muloqot", "kommunikats", "empatiya"] },
  { canonical: "Kontekst eslatilmadi", keywords: ["kontekst", "eslatil", "oldingi suhbat"] },
  { canonical: "To'siq tekshirilmadi", keywords: ["to'siq", "qulay vaqt", "ruxsat"] },
  { canonical: "Suhbatni boshqarish", keywords: ["nazorat", "boshqar", "control", "struktur", "bosqich", "ketma-ket", "jarayon", "professio", "etik", "nopro", "g'ayripro", "texnik", "skript", "chalkash", "tartib", "tuzilma", "o'tkazib yubor"] },
];

const normalizeType = (raw: string, rules: Array<{ canonical: string; keywords: string[] }>, fallback: string): string => {
  const lower = raw.toLowerCase().trim();
  for (const rule of rules) {
    if (rule.canonical.toLowerCase() === lower) return rule.canonical;
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) return rule.canonical;
    }
  }
  return fallback;
};

const normalizeObjectionType = (raw: string): string =>
  normalizeType(raw, OBJECTION_NORMALIZE, "Boshqa");

const normalizeErrorType = (raw: string): string =>
  normalizeType(raw, ERROR_NORMALIZE, "Boshqa xatolik");

export const getObjections = async (req: Request, res: Response): Promise<void> => {
  try {
    const where = await buildWhere(req);

    const analyses = await prisma.analysis.findMany({
      where: { audioFile: where },
      select: { objections: true },
    });

    const objCounts: Record<string, number> = {};
    for (const a of analyses) {
      const objs = a.objections as Array<{ type: string; count: number }>;
      for (const obj of objs) {
        const normalized = normalizeObjectionType(obj.type);
        objCounts[normalized] = (objCounts[normalized] || 0) + obj.count;
      }
    }

    const total = Object.values(objCounts).reduce((a, b) => a + b, 0);
    const result = Object.entries(objCounts)
      .map(([type, count]) => ({
        type,
        count,
        percent: total > 0 ? Math.round((count / total) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    success(res, result);
  } catch (err) {
    console.error("Dashboard objections error:", err);
    error(res, "E'tirozlar statistikasini olishda xatolik");
  }
};

export const getWinLoss = async (req: Request, res: Response): Promise<void> => {
  try {
    const where = await buildWhere(req);

    const audioFiles = await prisma.audioFile.findMany({
      where: { ...where, status: "done" },
      include: {
        analysis: { select: { winPoints: true, lossPoints: true } },
        manager: { select: { name: true } },
      },
    });

    const wins: Record<string, Array<{ description: string; timestamp: string; audioFileId: string }>> = {};
    const losses: Record<string, Array<{ description: string; timestamp: string; audioFileId: string }>> = {};

    for (const file of audioFiles) {
      const mName = file.manager?.name || "Noma'lum";
      const wp = file.analysis?.winPoints as Array<{ description: string; timestamp: string }> || [];
      const lp = file.analysis?.lossPoints as Array<{ description: string; timestamp: string }> || [];
      if (!wins[mName]) wins[mName] = [];
      if (!losses[mName]) losses[mName] = [];
      wins[mName].push(...wp.map((w) => ({ ...w, audioFileId: file.id })));
      losses[mName].push(...lp.map((l) => ({ ...l, audioFileId: file.id })));
    }

    // Har bir menejer uchun maks 10 ta
    const MAX_POINTS = 10;
    const limitedWins: typeof wins = {};
    const limitedLosses: typeof losses = {};
    for (const [name, pts] of Object.entries(wins)) {
      limitedWins[name] = pts.slice(0, MAX_POINTS);
    }
    for (const [name, pts] of Object.entries(losses)) {
      limitedLosses[name] = pts.slice(0, MAX_POINTS);
    }

    const totalWins = Object.values(wins).reduce((s, pts) => s + pts.length, 0);
    const totalLosses = Object.values(losses).reduce((s, pts) => s + pts.length, 0);

    success(res, { wins: limitedWins, losses: limitedLosses, totalWins, totalLosses });
  } catch (err) {
    console.error("Dashboard win/loss error:", err);
    error(res, "G'alaba/yo'qotish statistikasini olishda xatolik");
  }
};

export const getCallsTrend = async (req: Request, res: Response): Promise<void> => {
  try {
    const where = await buildWhere(req);

    // Tahlil qilinganlar (done) — callDate bo'yicha
    const doneFiles = await prisma.audioFile.findMany({
      where: { ...where, status: "done" },
      select: { callDate: true, createdAt: true },
      orderBy: { callDate: "asc" },
    });

    // Sinxron qilinganlar — faqat haqiqiy audio fayllar (no_audio placeholder'lar chiqarib tashlanadi)
    const allFiles = await prisma.audioFile.findMany({
      where: { ...where, status: { not: "no_audio" } },
      select: { callDate: true, createdAt: true },
      orderBy: { callDate: "asc" },
    });

    const doneCounts: Record<string, number> = {};
    for (const file of doneFiles) {
      const day = (file.callDate || file.createdAt).toISOString().split("T")[0];
      doneCounts[day] = (doneCounts[day] || 0) + 1;
    }

    const syncCounts: Record<string, number> = {};
    for (const file of allFiles) {
      const day = (file.callDate || file.createdAt).toISOString().split("T")[0];
      syncCounts[day] = (syncCounts[day] || 0) + 1;
    }

    // Barcha kunlarni birlashtirish
    const allDays = new Set([...Object.keys(doneCounts), ...Object.keys(syncCounts)]);
    const result = Array.from(allDays)
      .sort()
      .map((date) => ({
        date,
        analyzed: doneCounts[date] || 0,
        synced: syncCounts[date] || 0,
      }));

    success(res, result);
  } catch (err) {
    console.error("Dashboard calls trend error:", err);
    error(res, "Qo'ng'iroqlar trendi olishda xatolik");
  }
};

export const getSpeechRatio = async (req: Request, res: Response): Promise<void> => {
  try {
    const where = await buildWhere(req);

    const audioFiles = await prisma.audioFile.findMany({
      where: { ...where, status: "done" },
      include: {
        analysis: { select: { managerSpeech: true, clientSpeech: true } },
        manager: { select: { name: true } },
      },
    });

    let totalManager = 0;
    let totalClient = 0;
    const managerRatios: Record<string, { manager: number; client: number; count: number }> = {};

    for (const file of audioFiles) {
      if (!file.analysis) continue;
      totalManager += file.analysis.managerSpeech;
      totalClient += file.analysis.clientSpeech;
      const mName = file.manager?.name || "Noma'lum";
      if (!managerRatios[mName]) managerRatios[mName] = { manager: 0, client: 0, count: 0 };
      managerRatios[mName].manager += file.analysis.managerSpeech;
      managerRatios[mName].client += file.analysis.clientSpeech;
      managerRatios[mName].count += 1;
    }

    const count = audioFiles.filter((f) => f.analysis).length;
    const teamManager = count > 0 ? Math.round(totalManager / count) : 50;
    const team = {
      manager: teamManager,
      client: 100 - teamManager,
    };

    const managers = Object.entries(managerRatios).map(([name, r]) => {
      const m = Math.round(r.manager / r.count);
      return { name, manager: m, client: 100 - m };
    });

    success(res, { team, managers });
  } catch (err) {
    console.error("Dashboard speech ratio error:", err);
    error(res, "Nutq nisbati olishda xatolik");
  }
};

export const getManagerDurations = async (req: Request, res: Response): Promise<void> => {
  try {
    const where = await buildWhere(req);

    const audioFiles = await prisma.audioFile.findMany({
      where: { ...where, status: "done" },
      select: {
        duration: true,
        manager: { select: { name: true } },
      },
    });

    const managerDurations: Record<string, { total: number; count: number }> = {};

    for (const file of audioFiles) {
      const mName = file.manager?.name || "Noma'lum";
      if (!managerDurations[mName]) managerDurations[mName] = { total: 0, count: 0 };
      managerDurations[mName].total += file.duration || 0;
      managerDurations[mName].count += 1;
    }

    const managers = Object.entries(managerDurations).map(([name, d]) => ({
      name,
      avgDuration: d.count > 0 ? Math.round(d.total / d.count) : 0,
      totalDuration: d.total,
      callsCount: d.count,
    }));

    success(res, managers);
  } catch (err) {
    console.error("Dashboard manager durations error:", err);
    error(res, "Menejer davomiyligi olishda xatolik");
  }
};

export const getSummary = async (req: Request, res: Response): Promise<void> => {
  try {
    const stats = await getStatsData(req);
    success(res, stats);
  } catch (err) {
    console.error("Dashboard summary error:", err);
    error(res, "Summary olishda xatolik");
  }
};

export const getCategoryStats = async (req: Request, res: Response): Promise<void> => {
  try {
    const where = await buildWhere(req);

    const audioFiles = await prisma.audioFile.findMany({
      where: { ...where, status: "done" },
      select: { category: true, isSale: true },
    });

    const categoryMap: Record<string, string> = {
      sotuv: "1-Qo'ng'iroq",
      qayta: "Qayta qo'ng'iroq",
      boshqa: "Boshqa",
    };

    const counts: Record<string, number> = {};
    for (const file of audioFiles) {
      const cat = file.category || "boshqa";
      counts[cat] = (counts[cat] || 0) + 1;
    }
    // Sotuv — unique leadId bo'yicha
    const salesLeads = await prisma.audioFile.findMany({
      where: { ...where, isSale: true, leadId: { not: null } },
      select: { leadId: true },
      distinct: ["leadId"],
    });
    const salesCount = salesLeads.length;

    const categories = Object.entries(counts).map(([key, count]) => ({
      name: categoryMap[key] || key,
      count,
    }));

    // Sotuv (won lidlar) qo'shish
    categories.push({ name: "Sotuv", count: salesCount });

    success(res, { total: audioFiles.length, categories });
  } catch (err) {
    console.error("Dashboard category stats error:", err);
    error(res, "Kategoriya statistikasini olishda xatolik");
  }
};

export const getSalesStats = async (req: Request, res: Response): Promise<void> => {
  try {
    // Aktiv menejerlar
    const activeMgrs = await prisma.manager.findMany({
      where: { companyId: req.companyId, isActive: true },
      select: { id: true, name: true },
    });
    const activeIds = activeMgrs.map(m => m.id);
    const mgrNameMap = new Map(activeMgrs.map(m => [m.id, m.name]));

    // Sana oralig'i — voronka/dashboard bilan bir xil
    const salesDateRange = getDateRange(
      (req.query.period as string) || "month",
      req.query.dateFrom as string | undefined,
      req.query.dateTo as string | undefined,
    );

    // Sotuvlar — saleClosedAt + saleResponsibleManagerId (AmoCRM bilan bir xil)
    const salesWhere: Record<string, unknown> = {
      companyId: req.companyId,
      saleResponsibleManagerId: { in: activeIds },
      isSale: true,
      leadId: { not: null },
    };
    if (salesDateRange) salesWhere.saleClosedAt = salesDateRange;

    const salesLeads = await prisma.audioFile.findMany({
      where: salesWhere,
      select: { leadId: true, saleResponsibleManagerId: true },
      distinct: ["leadId"],
    });

    const total = salesLeads.length;
    const managerCounts: Record<string, number> = {};
    for (const s of salesLeads) {
      const name = mgrNameMap.get(s.saleResponsibleManagerId || "") || "Noma'lum";
      managerCounts[name] = (managerCounts[name] || 0) + 1;
    }

    const managers = Object.entries(managerCounts)
      .map(([name, count]) => ({
        name,
        count,
        percent: total > 0 ? Math.round((count / total) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    success(res, { total, managers });
  } catch (err) {
    console.error("Dashboard sales stats error:", err);
    error(res, "Savdo statistikasini olishda xatolik");
  }
};

export const getSalesTrend = async (req: Request, res: Response): Promise<void> => {
  try {
    const activeIds = await prisma.manager.findMany({
      where: { companyId: req.companyId, isActive: true },
      select: { id: true },
    }).then(ms => ms.map(m => m.id));

    const dateRange = getDateRange(
      (req.query.period as string) || "month",
      req.query.dateFrom as string | undefined,
      req.query.dateTo as string | undefined,
    );

    const salesWhere: Record<string, unknown> = {
      companyId: req.companyId,
      saleResponsibleManagerId: { in: activeIds },
      isSale: true,
      leadId: { not: null },
    };
    if (dateRange) salesWhere.saleClosedAt = dateRange;

    // Sotuvlar — saleClosedAt bo'yicha (AmoCRM bilan bir xil trend)
    const salesFiles = await prisma.audioFile.findMany({
      where: salesWhere,
      select: { saleClosedAt: true, leadId: true },
      distinct: ["leadId"],
      orderBy: { saleClosedAt: "asc" },
    });

    const dailyCounts: Record<string, number> = {};
    for (const file of salesFiles) {
      if (!file.saleClosedAt) continue;
      const day = file.saleClosedAt.toISOString().split("T")[0];
      dailyCounts[day] = (dailyCounts[day] || 0) + 1;
    }

    // Kunlik yig'indi (cumulative) ham qo'shamiz
    let cumulative = 0;
    const result = Object.entries(dailyCounts).map(([date, count]) => {
      cumulative += count;
      return { date, count, cumulative };
    });

    success(res, result);
  } catch (err) {
    console.error("Dashboard sales trend error:", err);
    error(res, "Savdo trendi olishda xatolik");
  }
};

// Helper for summary (reuse stats logic)
const getStatsData = async (req: Request) => {
  const where = await buildWhere(req);
  const audioFiles = await prisma.audioFile.findMany({
    where: { ...where, status: "done" },
    include: { analysis: true, manager: { select: { name: true } } },
  });
  return { totalCalls: audioFiles.length, files: audioFiles };
};

// ─────────────────────────────────────────────────────────────────────────
// EDIT-001 + EDIT-003 — Dashboard 2-darajali tuzilma + Sotuv tsikli
// ─────────────────────────────────────────────────────────────────────────
// GET /api/dashboard/overview?period=today|week|month|year|custom&dateFrom=&dateTo=
//      &pipelineIds=0,50&managerIds=...&sourceIds=...
//
// Javob:
//   {
//     period: { key, from, to },
//     overall: {            // YUQORI BLOK (umumiy ko'rsatkichlar)
//       totalLeadCount,     // davrda yaratilgan barcha lidlar
//       totalConversion,    // sotuv / "chek tekshirildi" × 100  (yopilgan dealdan)
//       totalSales,         // chek tekshirildidan boshlab — yopilgan/sotilganlar
//       avgCheck,           // bitta sotuvdagi o'rtacha summa
//     },
//     qualified: {          // PASTKI BLOK (sifatli ko'rsatkichlar)
//       qualifiedLeadCount, // chek tekshirildi etapidan o'tgan lidlar
//       qualifiedConversion,// to'liq to'lov / chek tekshirildi × 100
//       fullPaymentCount,   // to'liq to'lov qilganlar (qisman emas)
//       fullPaymentRevenue, // faqat to'liq to'lov summasi
//     },
//     cycle: {              // SOTUV TSIKLI (EDIT-003)
//       avgDays, medianDays, minDays, maxDays, sampleCount,
//     }
//   }
//
// "Chek tekshirildi" etapi = SalesLead.closedAt IS NOT NULL (yopilgan deal — won
// yoki lost — chekdan o'tgan). Hozir mavjud sales overview shuni "qualifiedLeadCount"
// deb hisoblaydi. Bu endpoint mantiqni dashboard formati bo'yicha qaytaradi.

const parseCsvNum = (v: unknown): number[] | null => {
  if (typeof v !== "string" || !v.trim()) return null;
  const arr = v.split(",").map((s) => Number(s.trim())).filter((n) => !Number.isNaN(n));
  return arr.length > 0 ? arr : null;
};

const parseCsvStr = (v: unknown): string[] | null => {
  if (typeof v !== "string" || !v.trim()) return null;
  const arr = v.split(",").map((s) => s.trim()).filter(Boolean);
  return arr.length > 0 ? arr : null;
};

// Tashkent timezone'da kun boshi/oxirini olish — sales.controller bilan bir xil
const TZ_OFFSET_HOURS = 5;
const nowTashkent = (): Date => new Date(Date.now() + TZ_OFFSET_HOURS * 3600 * 1000);
const tzStartOfDay = (y: number, m: number, d: number): Date =>
  new Date(Date.UTC(y, m - 1, d, -TZ_OFFSET_HOURS, 0, 0));
const tzEndOfDay = (y: number, m: number, d: number): Date =>
  new Date(Date.UTC(y, m - 1, d, 23 - TZ_OFFSET_HOURS, 59, 59, 999));

// Dashboard overview uchun Tashkent-aware kun oraliqlari.
// SalesLead.leadCreatedAt/closedAt UTC bo'yicha saqlanadi; period filtrlari
// foydalanuvchining mahalliy kuniga to'g'ri kelishi uchun TZ ni inobatga olamiz.
const getOverviewDateRange = (
  period: string,
  dateFrom?: string,
  dateTo?: string,
): { gte?: Date; lte?: Date } | null => {
  const t = nowTashkent();
  const y = t.getUTCFullYear();
  const m = t.getUTCMonth() + 1;
  const d = t.getUTCDate();

  switch (period) {
    case "today":
      return { gte: tzStartOfDay(y, m, d), lte: tzEndOfDay(y, m, d) };
    case "yesterday": {
      const y2 = new Date(Date.UTC(y, m - 1, d - 1));
      return {
        gte: tzStartOfDay(y2.getUTCFullYear(), y2.getUTCMonth() + 1, y2.getUTCDate()),
        lte: tzEndOfDay(y2.getUTCFullYear(), y2.getUTCMonth() + 1, y2.getUTCDate()),
      };
    }
    case "week": {
      const day = t.getUTCDay(); // 0=Yak ... 6=Shanba
      const diff = day === 0 ? 6 : day - 1;
      const mon = new Date(Date.UTC(y, m - 1, d - diff));
      return {
        gte: tzStartOfDay(mon.getUTCFullYear(), mon.getUTCMonth() + 1, mon.getUTCDate()),
        lte: tzEndOfDay(y, m, d),
      };
    }
    case "month": {
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return { gte: tzStartOfDay(y, m, 1), lte: tzEndOfDay(y, m, lastDay) };
    }
    case "year":
      return { gte: tzStartOfDay(y, 1, 1), lte: tzEndOfDay(y, m, d) };
    case "custom": {
      const range: { gte?: Date; lte?: Date } = {};
      if (dateFrom) {
        const [yy, mm, dd] = dateFrom.split("-").map(Number);
        if (yy && mm && dd) range.gte = tzStartOfDay(yy, mm, dd);
      }
      if (dateTo) {
        const [yy, mm, dd] = dateTo.split("-").map(Number);
        if (yy && mm && dd) range.lte = tzEndOfDay(yy, mm, dd);
      }
      return Object.keys(range).length > 0 ? range : null;
    }
    case "all":
      return null;
    default:
      return null;
  }
};

const cleanPriceForDash = (p: number | null | undefined): number => {
  const n = Number(p) || 0;
  if (n < 0) return 0;
  if (n > 100_000_000) return 0; // outlier
  return n;
};

const MIN_AVG_CHECK_DASH = (() => {
  const raw = Number(process.env.MIN_AVG_CHECK_AMOUNT);
  return Number.isFinite(raw) && raw >= 0 ? raw : 500_000;
})();

// O'rtacha chek — mayda test sotuvlar e'tiborga olinmaydi
const computeAvgCheckDash = (prices: Array<number | null | undefined>): number => {
  const eligible: number[] = [];
  for (const p of prices) {
    const v = cleanPriceForDash(p);
    if (v >= MIN_AVG_CHECK_DASH) eligible.push(v);
  }
  if (eligible.length === 0) return 0;
  return Math.round(eligible.reduce((a, b) => a + b, 0) / eligible.length);
};

export const getOverview = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = req.companyId!;
    const period = (req.query.period as string) || "month";
    const dateFrom = req.query.dateFrom as string | undefined;
    const dateTo = req.query.dateTo as string | undefined;
    const pipelineIds = parseCsvNum(req.query.pipelineIds);
    const managerIds = parseCsvStr(req.query.managerIds);
    const sourceIds = parseCsvStr(req.query.sourceIds);

    const dateRange = getOverviewDateRange(period, dateFrom, dateTo);

    // Faqat faol menejerlar bilan ishlaymiz — sales overview bilan bir xil mantiq
    const activeMgrs = await prisma.manager.findMany({
      where: { companyId, isActive: true },
      select: { id: true },
    });
    const activeIds = activeMgrs.map((m) => m.id);

    // Effektiv manager filtri (agar query da managerIds berilgan bo'lsa, faqat o'shalar
    // aktivlar bilan kesishishi mumkin)
    const effectiveManagerIds = managerIds
      ? managerIds.filter((id) => activeIds.includes(id))
      : activeIds;

    // Pipeline filter aktiv bo'lsa, Lead jadvalida filter qilish uchun
    // shu pipeline(lar)dagi dealarning bitrixLeadId to'plamini olamiz.
    let leadBitrixIdsFromPipelines: number[] | null = null;
    if (pipelineIds) {
      const rows = await prisma.salesLead.findMany({
        where: {
          companyId,
          pipelineId: { in: pipelineIds },
          originalLeadId: { not: null },
        },
        select: { originalLeadId: true },
        distinct: ["originalLeadId"],
      });
      leadBitrixIdsFromPipelines = rows
        .map((r) => r.originalLeadId)
        .filter((v): v is number => v !== null);
    }

    // Source filter aktiv bo'lsa, deal queries uchun originalLeadId filter
    let bitrixLeadIdsFromSources: number[] | null = null;
    if (sourceIds) {
      const rows = await prisma.lead.findMany({
        where: { companyId, sourceId: { in: sourceIds } },
        select: { bitrixLeadId: true },
      });
      bitrixLeadIdsFromSources = rows.map((r) => r.bitrixLeadId);
    }

    // AmoCRM rejim aniqlash
    const hasAmoCredential = await prisma.amoCredential.findUnique({
      where: { companyId },
      select: { id: true },
    });

    // ─── 1) UMUMIY LIDLAR — davrda yaratilgan barcha lidlar ───
    let totalLeadCount = 0;
    if (hasAmoCredential) {
      const w: Record<string, unknown> = { companyId };
      if (dateRange) w.leadCreatedAt = dateRange;
      if (pipelineIds) w.pipelineId = { in: pipelineIds };
      if (effectiveManagerIds.length > 0) w.responsibleManagerId = { in: effectiveManagerIds };
      if (bitrixLeadIdsFromSources) w.originalLeadId = { in: bitrixLeadIdsFromSources };
      totalLeadCount = await prisma.salesLead.count({ where: w });
    } else {
      const w: Record<string, unknown> = { companyId };
      if (dateRange) w.dateCreate = dateRange;
      if (effectiveManagerIds.length > 0) w.responsibleManagerId = { in: effectiveManagerIds };
      if (sourceIds) w.sourceId = { in: sourceIds };
      if (leadBitrixIdsFromPipelines) w.bitrixLeadId = { in: leadBitrixIdsFromPipelines };
      totalLeadCount = await prisma.lead.count({ where: w });
    }

    // ─── 2) "CHEK TEKSHIRILDI" ETAPIDAN BOSHLAB — qualifiedLeadCount ───
    // Yopilgan barcha deallar (won + lost) — chek tekshiruvchi etapidan o'tgan.
    const closedW: Record<string, unknown> = { companyId };
    if (dateRange) closedW.closedAt = dateRange;
    else closedW.closedAt = { not: null };
    if (pipelineIds) closedW.pipelineId = { in: pipelineIds };
    if (effectiveManagerIds.length > 0) closedW.responsibleManagerId = { in: effectiveManagerIds };
    if (bitrixLeadIdsFromSources) closedW.originalLeadId = { in: bitrixLeadIdsFromSources };
    const qualifiedLeadCount = await prisma.salesLead.count({ where: closedW });

    // ─── 3) SOTUVLAR (won deallar + qisman to'lov bayrog'i) ───
    // Won — paymentDate (AmoCRM) yoki closedAt (Bitrix) davr ichida
    const wonWhere: Record<string, unknown> = { companyId, isSale: true };
    if (pipelineIds) wonWhere.pipelineId = { in: pipelineIds };
    if (effectiveManagerIds.length > 0) wonWhere.responsibleManagerId = { in: effectiveManagerIds };
    if (bitrixLeadIdsFromSources) wonWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
    if (dateRange) {
      wonWhere.OR = [
        { paymentDate: dateRange },
        { AND: [{ paymentDate: null }, { closedAt: dateRange }] },
      ];
    }
    const wonRows = await prisma.salesLead.findMany({
      where: wonWhere,
      select: {
        leadId: true,
        price: true,
        isPartialPayment: true,
        leadCreatedAt: true,
        paymentDate: true,
        closedAt: true,
      },
    });

    // Qisman to'lov — ochiq holatdagilar (closed bo'lmaganlar)
    const partialOpenWhere: Record<string, unknown> = {
      companyId,
      isPartialPayment: true,
      semanticId: { notIn: ["S", "F"] },
    };
    if (dateRange) partialOpenWhere.leadCreatedAt = dateRange;
    if (pipelineIds) partialOpenWhere.pipelineId = { in: pipelineIds };
    if (effectiveManagerIds.length > 0) partialOpenWhere.responsibleManagerId = { in: effectiveManagerIds };
    if (bitrixLeadIdsFromSources) partialOpenWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
    const partialOpenRows = await prisma.salesLead.findMany({
      where: partialOpenWhere,
      select: {
        leadId: true,
        price: true,
        isPartialPayment: true,
        leadCreatedAt: true,
        paymentDate: true,
        closedAt: true,
      },
    });

    // Dedup won + partial-open
    const saleIds = new Set<number>();
    const saleRows: typeof wonRows = [];
    for (const r of [...wonRows, ...partialOpenRows]) {
      if (saleIds.has(r.leadId)) continue;
      saleIds.add(r.leadId);
      saleRows.push(r);
    }

    const totalSales = saleRows.length; // chek tekshirildidan o'tgan + sotilgan deal
    const totalRevenue = saleRows.reduce((s, r) => s + cleanPriceForDash(r.price), 0);
    const avgCheck = computeAvgCheckDash(saleRows.map((r) => r.price));

    // Umumiy konversiya — sotuv / "chek tekshirildi" × 100
    // Agar qualifiedLeadCount 0 bo'lsa fallback umumiy lidga (Bitrix uchun, chunki
    // qualified yo'q bo'lishi mumkin).
    const totalConvBase = qualifiedLeadCount > 0 ? qualifiedLeadCount : totalLeadCount;
    const totalConversion =
      totalConvBase > 0 ? Math.round((totalSales / totalConvBase) * 1000) / 10 : 0;

    // ─── 4) SIFATLI BLOK — to'liq to'lov qilganlar ───
    // Sifatli lid = qualifiedLeadCount (chek tekshirildi etapidan o'tgan)
    // To'liq to'lov = sotuvlar - qisman to'lovlar
    const fullPaymentRows = saleRows.filter((r) => !r.isPartialPayment);
    const fullPaymentCount = fullPaymentRows.length;
    const fullPaymentRevenue = fullPaymentRows.reduce(
      (s, r) => s + cleanPriceForDash(r.price),
      0,
    );

    // Sifatli konversiya — to'liq to'lov / sifatli lid × 100
    const qualifiedConversion =
      qualifiedLeadCount > 0
        ? Math.round((fullPaymentCount / qualifiedLeadCount) * 1000) / 10
        : 0;

    // ─── 5) SOTUV TSIKLI (EDIT-003) ───
    // leadCreatedAt -> paymentDate || closedAt o'rtasidagi farq (kun)
    // Outlier ta'sirini kamaytirish uchun MEDIAN ishlatamiz.
    const cycleDays: number[] = [];
    const DAY_MS = 1000 * 60 * 60 * 24;
    for (const s of saleRows) {
      if (!s.leadCreatedAt) continue;
      const endDate = s.paymentDate || s.closedAt;
      if (!endDate) continue;
      const diffMs = endDate.getTime() - s.leadCreatedAt.getTime();
      if (diffMs >= 0) cycleDays.push(diffMs / DAY_MS);
    }
    cycleDays.sort((a, b) => a - b);
    const n = cycleDays.length;
    const round1 = (x: number) => Math.round(x * 10) / 10;
    let medianDays = 0;
    let trimmedAvgDays = 0;
    if (n > 0) {
      medianDays =
        n % 2 === 0
          ? (cycleDays[n / 2 - 1] + cycleDays[n / 2]) / 2
          : cycleDays[Math.floor(n / 2)];
      const p25 = cycleDays[Math.floor(n * 0.25)];
      const p75 = cycleDays[Math.floor(n * 0.75)];
      const trimmed = cycleDays.filter((dd) => dd >= p25 && dd <= p75);
      trimmedAvgDays =
        trimmed.length > 0
          ? trimmed.reduce((a, b) => a + b, 0) / trimmed.length
          : medianDays;
    }

    const cycle = {
      avgDays: round1(medianDays),
      medianDays: round1(medianDays),
      trimmedAvgDays: round1(trimmedAvgDays),
      rawAvgDays:
        n > 0 ? round1(cycleDays.reduce((a, b) => a + b, 0) / n) : 0,
      minDays: n > 0 ? round1(cycleDays[0]) : 0,
      maxDays: n > 0 ? round1(cycleDays[n - 1]) : 0,
      sampleCount: n,
    };

    // ─── 6) MANAGER WORK STATUS (EDIT-027) ───
    // Har sotuvchining bugungi kelish/ketish vaqti + status + bugungi call'lar soni.
    // Filter (managerIds) — dashboard'da kim tanlangan bo'lsa o'shalarni ko'rsatamiz.
    // Period filteridan mustaqil — har doim BUGUNGI (Toshkent) holatni ko'rsatadi.
    const managerWorkStatus = await buildManagerWorkStatus(companyId, effectiveManagerIds);

    success(res, {
      period: {
        key: period,
        from: dateRange?.gte?.toISOString() || null,
        to: dateRange?.lte?.toISOString() || null,
      },
      overall: {
        totalLeadCount,
        totalConversion,
        totalSales,
        totalRevenue,
        avgCheck,
      },
      qualified: {
        qualifiedLeadCount,
        qualifiedConversion,
        fullPaymentCount,
        fullPaymentRevenue,
        partialPaymentCount: totalSales - fullPaymentCount,
      },
      cycle,
      managerWorkStatus,
    });
  } catch (err) {
    console.error("Dashboard overview error:", err);
    error(res, "Dashboard overview olishda xatolik");
  }
};

/**
 * EDIT-027 — Har sotuvchining bugungi ish vaqti + status + call statistikasi.
 *
 * Faqat dashboard.controller.ts'dan ishlatiladi (alohida util faylda yozish o'rniga
 * shu yerda saqlanadi, work-control.controller.ts'ga tegmasdan).
 *
 * Toshkent timezone bo'yicha bugungi kun olinadi. `effectiveManagerIds` —
 * Dashboard filteri bo'yicha tanlangan (yoki barcha faol) menejerlar IDsi.
 */
const buildManagerWorkStatus = async (
  companyId: string,
  effectiveManagerIds: string[],
) => {
  if (effectiveManagerIds.length === 0) return [];

  const today = todayInTashkent();
  const { startUtc, endUtc } = tashkentDayBounds(today);

  const managers = await prisma.manager.findMany({
    where: { companyId, isActive: true, id: { in: effectiveManagerIds } },
    select: { id: true, name: true, photoUrl: true, customPhotoUrl: true, role: true },
    orderBy: { name: "asc" },
  });

  // Bugungi sessiyalar — bir so'rovda, managerId bo'yicha guruhlab.
  const sessions = await prisma.workSession.findMany({
    where: {
      manager: { companyId },
      managerId: { in: effectiveManagerIds },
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

  // Bugungi call statistikasi (jami soni)
  const callStats = await getCallStats({ companyId, fromUtc: startUtc, toUtc: endUtc });
  const callMap = new Map(callStats.map((c) => [c.managerId, c]));

  return managers.map((m) => {
    const mgrSessions = sessionsByMgr.get(m.id) || [];
    const first = mgrSessions[0];
    const last = mgrSessions[mgrSessions.length - 1];
    const totalMin = mgrSessions.reduce((sum, s) => {
      if (s.totalMinutes != null) return sum + s.totalMinutes;
      if (s.checkOut) return sum + Math.round((s.checkOut.getTime() - s.checkIn.getTime()) / 60_000);
      // Ochiq sessiya — hozirgi vaqtgacha (real-time)
      return sum + Math.round((Date.now() - s.checkIn.getTime()) / 60_000);
    }, 0);

    const isOpen = mgrSessions.some((s) => s.checkOut === null);
    const status: "absent" | "working" | "left" =
      mgrSessions.length === 0 ? "absent" : isOpen ? "working" : "left";

    const cs = callMap.get(m.id);

    return {
      managerId: m.id,
      name: m.name,
      photoUrl: m.customPhotoUrl || m.photoUrl,
      role: m.role,
      checkIn: first ? toTashkentTime(first.checkIn) : null,
      checkOut: last && last.checkOut ? toTashkentTime(last.checkOut) : null,
      status,
      totalMinutesToday: mgrSessions.length > 0 ? totalMin : 0,
      totalWorkHM: mgrSessions.length > 0 ? minutesToHM(totalMin) : null,
      normMinutes: WORK_NORM_MINUTES,
      normMet: mgrSessions.length > 0 && !isOpen ? totalMin >= WORK_NORM_MINUTES : null,
      callsToday: cs?.totalCalls ?? 0,
    };
  });
};
