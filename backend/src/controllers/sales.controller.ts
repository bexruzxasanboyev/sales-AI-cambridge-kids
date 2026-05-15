import { Request, Response } from "express";
import axios from "axios";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";
import { cache } from "../utils/cache";

const BITRIX_WEBHOOK =
  process.env.BITRIX_WEBHOOK_URL ||
  "https://prosalesgroup.bitrix24.ru/rest/10/bi48ru99uyeu7dag";

async function bitrixCall(
  method: string,
  payload: Record<string, unknown> = {}
): Promise<{ result?: unknown; total?: number; next?: number }> {
  const resp = await axios.post(
    `${BITRIX_WEBHOOK}/${method}.json`,
    payload,
    {
      headers: { "Content-Type": "application/json" },
      validateStatus: (s) => s < 500,
      timeout: 30000,
    }
  );
  return resp.data;
}

async function bitrixFetchAll<T>(
  method: string,
  payload: Record<string, unknown>
): Promise<T[]> {
  const items: T[] = [];
  let start = 0;
  while (true) {
    const resp = await bitrixCall(method, { ...payload, start });
    const batch = (resp.result as T[]) || [];
    items.push(...batch);
    if (resp.next === undefined || batch.length === 0) break;
    start = resp.next;
    if (resp.total !== undefined && start >= resp.total) break;
  }
  return items;
}

// Bitrix SOURCE (Lead istovchnik) map cache — crm.status.list ENTITY_ID=SOURCE
// 10 daqiqa cache qilinadi
let sourceMapCache: { map: Map<string, string>; expiresAt: number } | null = null;
async function getSourceMap(): Promise<Map<string, string>> {
  if (sourceMapCache && sourceMapCache.expiresAt > Date.now()) {
    return sourceMapCache.map;
  }
  const resp = await bitrixCall("crm.status.list", {
    filter: { ENTITY_ID: "SOURCE" },
  });
  const map = new Map<string, string>();
  for (const s of (resp.result as Array<{ STATUS_ID: string; NAME: string }>) || []) {
    map.set(s.STATUS_ID, s.NAME);
  }
  sourceMapCache = { map, expiresAt: Date.now() + 10 * 60 * 1000 };
  return map;
}

// Frontenddan kelgan sourceIds parametrni parse qilish
const parseSourceIds = (raw: unknown): string[] | null => {
  if (!raw) return null;
  const arr = Array.isArray(raw) ? raw : String(raw).split(",");
  const clean = arr.map((s) => String(s).trim()).filter(Boolean);
  return clean.length > 0 ? clean : null;
};

// Source filter aktiv bo'lganda tegishli Lead.bitrixLeadId to'plamini qaytaradi.
// SalesLead.originalLeadId shu to'plamda bo'lgan deallar filterlanadi.
const resolveBitrixLeadIdsForSources = async (
  companyId: string,
  sourceIds: string[]
): Promise<number[]> => {
  const rows = await prisma.lead.findMany({
    where: { companyId, sourceId: { in: sourceIds } },
    select: { bitrixLeadId: true },
  });
  return rows.map((r) => r.bitrixLeadId);
};

// Outlier price guard — Bitrix'da ba'zida mijozlar narxni noto'g'ri kiritishadi
// (ortiqcha nollar bilan). 100 mln UZS dan yuqori qiymatlar revenue hisob-
// kitoblarida CHIQARIB TASHLANADI, lekin sale count saqlanadi.
const MAX_REALISTIC_PRICE_UZS = 100_000_000;
const cleanPrice = (p: number | null | undefined): number => {
  const n = Number(p) || 0;
  if (n < 0) return 0;
  if (n > MAX_REALISTIC_PRICE_UZS) return 0;
  return n;
};

// O'rtacha chek hisoblashda mayda test/"mambit" sotuvlarni chiqarib tashlash uchun
// minimal summa chegarasi (env: MIN_AVG_CHECK_AMOUNT, default 500_000 UZS).
// Bu threshold faqat avgCheck'ga ta'sir qiladi — totalRevenue, salesCount, va
// boshqa KPI'lar o'zgarmaydi.
const MIN_AVG_CHECK_AMOUNT = (() => {
  const raw = Number(process.env.MIN_AVG_CHECK_AMOUNT);
  return Number.isFinite(raw) && raw >= 0 ? raw : 500_000;
})();

// O'rtacha chek hisoblash — mayda sotuvlarni e'tiborga olmasdan.
// pricesSrc: deal price'lar ro'yxati (cleanPrice o'tkazilgan bo'lishi shart emas).
const computeAvgCheck = (pricesSrc: Array<number | null | undefined>): number => {
  const eligible: number[] = [];
  for (const p of pricesSrc) {
    const v = cleanPrice(p);
    if (v >= MIN_AVG_CHECK_AMOUNT) eligible.push(v);
  }
  if (eligible.length === 0) return 0;
  return eligible.reduce((a, b) => a + b, 0) / eligible.length;
};

// Barcha hisob-kitoblar Tashkent timezone (UTC+5) bo'yicha bir xil bo'lishi uchun
// markazlashtirilgan helper'lar.
const TASHKENT_OFFSET_HOURS = 5;

// Tashkent vaqtiga moslangan "hozir" — server timezone'dan qat'iy nazar.
const nowInTashkent = (): Date => {
  const utcNow = Date.now();
  return new Date(utcNow + TASHKENT_OFFSET_HOURS * 3600 * 1000);
};

// Tashkent sanasining 00:00 UTC ko'rinishini qaytaradi.
// Masalan tashkentStartOfDay(2026, 4, 1) → UTC 2026-03-31 19:00:00
const tashkentStartOfDay = (y: number, m: number, d: number): Date =>
  new Date(Date.UTC(y, m - 1, d, -TASHKENT_OFFSET_HOURS, 0, 0));

// Tashkent sanasining 23:59:59.999 UTC ko'rinishini qaytaradi.
const tashkentEndOfDay = (y: number, m: number, d: number): Date =>
  new Date(Date.UTC(y, m - 1, d, 23 - TASHKENT_OFFSET_HOURS, 59, 59, 999));

const getDateRange = (
  period: string,
  dateFrom?: string,
  dateTo?: string
): { gte?: Date; lte?: Date } | null => {
  const tNow = nowInTashkent();
  const y = tNow.getUTCFullYear();
  const m = tNow.getUTCMonth() + 1; // 1..12
  const d = tNow.getUTCDate();

  switch (period) {
    case "today": {
      return { gte: tashkentStartOfDay(y, m, d), lte: tashkentEndOfDay(y, m, d) };
    }
    case "yesterday": {
      // Kecha = bugun - 1
      const yest = new Date(Date.UTC(y, m - 1, d - 1));
      return {
        gte: tashkentStartOfDay(yest.getUTCFullYear(), yest.getUTCMonth() + 1, yest.getUTCDate()),
        lte: tashkentEndOfDay(yest.getUTCFullYear(), yest.getUTCMonth() + 1, yest.getUTCDate()),
      };
    }
    case "week": {
      // Dushanba = hafta boshi (Tashkent'da bugun qaysi kun ekanligi bo'yicha)
      const day = tNow.getUTCDay(); // 0 yakshanba .. 6 shanba
      const diff = day === 0 ? 6 : day - 1;
      const monday = new Date(Date.UTC(y, m - 1, d - diff));
      return {
        gte: tashkentStartOfDay(
          monday.getUTCFullYear(),
          monday.getUTCMonth() + 1,
          monday.getUTCDate()
        ),
        lte: tashkentEndOfDay(y, m, d),
      };
    }
    case "month": {
      // AmoCRM "current_month" filtri butun joriy oyni qamrab oladi (1-kundan oxirigacha).
      // Mos kelishi uchun biz ham oy oxirigacha boramiz — paymentDate (Дата платежа)
      // kelajakdagi sanaga ham qo'yilishi mumkin.
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate(); // m+1, day 0 = oxirgi kun
      return {
        gte: tashkentStartOfDay(y, m, 1),
        lte: tashkentEndOfDay(y, m, lastDay),
      };
    }
    case "last3months": {
      const start = new Date(Date.UTC(y, m - 1 - 3, d));
      return {
        gte: tashkentStartOfDay(start.getUTCFullYear(), start.getUTCMonth() + 1, start.getUTCDate()),
        lte: tashkentEndOfDay(y, m, d),
      };
    }
    case "last6months": {
      const start = new Date(Date.UTC(y, m - 1 - 6, d));
      return {
        gte: tashkentStartOfDay(start.getUTCFullYear(), start.getUTCMonth() + 1, start.getUTCDate()),
        lte: tashkentEndOfDay(y, m, d),
      };
    }
    case "quarter": {
      const qStart = Math.floor((m - 1) / 3) * 3 + 1;
      return {
        gte: tashkentStartOfDay(y, qStart, 1),
        lte: tashkentEndOfDay(y, m, d),
      };
    }
    case "year": {
      return {
        gte: tashkentStartOfDay(y, 1, 1),
        lte: tashkentEndOfDay(y, m, d),
      };
    }
    case "custom": {
      // dateFrom/dateTo format: 'YYYY-MM-DD' Tashkent local kun.
      const range: { gte?: Date; lte?: Date } = {};
      if (dateFrom) {
        const [yy, mm, dd] = dateFrom.split("-").map(Number);
        if (yy && mm && dd) range.gte = tashkentStartOfDay(yy, mm, dd);
      }
      if (dateTo) {
        const [yy, mm, dd] = dateTo.split("-").map(Number);
        if (yy && mm && dd) range.lte = tashkentEndOfDay(yy, mm, dd);
      }
      return Object.keys(range).length > 0 ? range : null;
    }
    case "all":
      return null;
    default:
      return null;
  }
};

// Joriy davr uchun ekvivalent "oldingi davr"ni hisoblash
const getPreviousRange = (
  period: string,
  current: { gte?: Date; lte?: Date } | null
): { gte?: Date; lte?: Date } | null => {
  if (!current?.gte) return null;
  const gte = current.gte;
  const lte = current.lte || new Date();
  const now = new Date();

  switch (period) {
    case "today": {
      // Kecha
      const start = new Date(gte);
      start.setDate(start.getDate() - 1);
      const end = new Date(gte);
      return { gte: start, lte: end };
    }
    case "yesterday": {
      const start = new Date(gte);
      start.setDate(start.getDate() - 1);
      return { gte: start, lte: gte };
    }
    case "week": {
      const start = new Date(gte);
      start.setDate(start.getDate() - 7);
      return { gte: start, lte: gte };
    }
    case "month": {
      // O'tgan oyning shu oraliq (1–bugun)
      const start = new Date(gte);
      start.setMonth(start.getMonth() - 1);
      const end = new Date(now);
      end.setMonth(end.getMonth() - 1);
      return { gte: start, lte: end };
    }
    case "last3months": {
      // Oldingi 3 oy
      const start = new Date(gte);
      start.setMonth(start.getMonth() - 3);
      return { gte: start, lte: gte };
    }
    case "last6months": {
      const start = new Date(gte);
      start.setMonth(start.getMonth() - 6);
      return { gte: start, lte: gte };
    }
    case "quarter": {
      const start = new Date(gte);
      start.setMonth(start.getMonth() - 3);
      return { gte: start, lte: gte };
    }
    case "year": {
      const start = new Date(gte);
      start.setFullYear(start.getFullYear() - 1);
      return { gte: start, lte: gte };
    }
    case "custom": {
      const length = lte.getTime() - gte.getTime();
      const end = new Date(gte.getTime() - 1);
      const start = new Date(gte.getTime() - length);
      return { gte: start, lte: end };
    }
    default:
      return null;
  }
};

// Bitrix'da Kval lid = Lead.isConverted (STATUS_ID === 'CONVERTED' → deal'ga o'tgan)
// Konversiya = sotuv / kval lid × 100

interface ManagerStats {
  leadCount: number;           // Lead — barcha
  qualifiedLeadCount: number;  // Lead.isConverted = true (kval)
  salesCount: number;          // SalesLead (deal) isSale = true
  revenue: number;             // tushum
  conversionRate: number;      // sotuv / kval × 100
}

const computeByManagerMap = async (
  companyId: string,
  dateRange: { gte?: Date; lte?: Date } | null,
  pipelineIds: number[] | null = null,
  managerIds: string[] | null = null,
  sourceIds: string[] | null = null,
  bitrixLeadIdsFromSources: number[] | null = null,
  // Bitrix rejimida Lead jadvali pipelineId saqlamaydi — shu pipeline'lardagi
  // SalesLead.originalLeadId to'plamini Lead.bitrixLeadId filter sifatida olamiz.
  leadBitrixIdsFromPipelines: number[] | null = null
): Promise<Map<string, ManagerStats>> => {
  const map = new Map<string, ManagerStats>();
  const ensure = (mId: string): ManagerStats => {
    if (!map.has(mId)) {
      map.set(mId, {
        leadCount: 0,
        qualifiedLeadCount: 0,
        salesCount: 0,
        revenue: 0,
        conversionRate: 0,
      });
    }
    return map.get(mId)!;
  };

  // 1) Leadlar — AmoCRM rejimida SalesLead (har bir lid = SalesLead),
  //    Bitrix rejimida Lead jadvalidan
  const hasAmoCred = await prisma.amoCredential.findUnique({
    where: { companyId },
    select: { id: true },
  });
  if (hasAmoCred) {
    const leadW: Record<string, unknown> = { companyId };
    if (dateRange) leadW.leadCreatedAt = dateRange;
    if (pipelineIds) leadW.pipelineId = { in: pipelineIds };
    if (managerIds) leadW.responsibleManagerId = { in: managerIds };
    const sLeads = await prisma.salesLead.findMany({
      where: leadW,
      select: { responsibleManagerId: true },
    });
    for (const l of sLeads) {
      const mId = l.responsibleManagerId;
      if (!mId) continue;
      const cur = ensure(mId);
      cur.leadCount += 1;
    }
  } else {
    const leadWhere: Record<string, unknown> = { companyId };
    if (dateRange) leadWhere.dateCreate = dateRange;
    if (managerIds) leadWhere.responsibleManagerId = { in: managerIds };
    if (sourceIds) leadWhere.sourceId = { in: sourceIds };
    // Pipeline filter: Bitrix Lead jadvalida pipelineId yo'q, lekin shu
    // pipeline'lardagi SalesLead.originalLeadId orqali bitrixLeadId aniqlanadi.
    if (leadBitrixIdsFromPipelines) {
      leadWhere.bitrixLeadId =
        leadBitrixIdsFromPipelines.length > 0
          ? { in: leadBitrixIdsFromPipelines }
          : { in: [-1] };
    }
    const leads = await prisma.lead.findMany({
      where: leadWhere,
      select: { responsibleManagerId: true },
    });
    for (const l of leads) {
      const mId = l.responsibleManagerId;
      if (!mId) continue;
      const cur = ensure(mId);
      cur.leadCount += 1;
    }
  }

  // 2) Qual lid = bu davrda yopilgan deallar — Bitrix: semanticId IN (S,F);
  //    AmoCRM: closedAt IS NOT NULL (semanticId yo'q)
  const closedWhere: Record<string, unknown> = { companyId };
  if (dateRange) {
    closedWhere.closedAt = dateRange;
  } else {
    closedWhere.closedAt = { not: null };
  }
  if (pipelineIds) closedWhere.pipelineId = { in: pipelineIds };
  if (managerIds) closedWhere.responsibleManagerId = { in: managerIds };
  if (bitrixLeadIdsFromSources) {
    closedWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
  }
  const closedDeals = await prisma.salesLead.findMany({
    where: closedWhere,
    select: {
      responsibleManagerId: true,
    },
  });
  for (const d of closedDeals) {
    const mId = d.responsibleManagerId;
    if (!mId) continue;
    const cur = ensure(mId);
    cur.qualifiedLeadCount += 1;
  }

  // 2b) Sotuvlar — paymentDate (AmoCRM) yoki closedAt (Bitrix) bo'yicha
  const saleWhere: Record<string, unknown> = { companyId, isSale: true };
  if (pipelineIds) saleWhere.pipelineId = { in: pipelineIds };
  if (managerIds) saleWhere.responsibleManagerId = { in: managerIds };
  if (bitrixLeadIdsFromSources) {
    saleWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
  }
  if (dateRange) {
    saleWhere.OR = [
      { paymentDate: dateRange },
      { AND: [{ paymentDate: null }, { closedAt: dateRange }] },
    ];
  }
  const saleDeals = await prisma.salesLead.findMany({
    where: saleWhere,
    select: { responsibleManagerId: true, price: true },
  });
  for (const d of saleDeals) {
    const mId = d.responsibleManagerId;
    if (!mId) continue;
    const cur = ensure(mId);
    cur.salesCount += 1;
    cur.revenue += cleanPrice(d.price);
  }

  // Qisman to'lov dealari ochiq holatda ham bo'lishi mumkin (semantic P/not closed).
  // Shularni ham qo'shamiz (davr bo'yicha leadCreatedAt yoki closedAt orqali).
  const partialWhere: Record<string, unknown> = {
    companyId,
    isPartialPayment: true,
    // Closed dealar yuqoridagi closedDeals'da sanab bo'lingan, bularni dublikatga kiritmaymiz
    semanticId: { notIn: ["S", "F"] },
  };
  if (dateRange) partialWhere.leadCreatedAt = dateRange;
  if (pipelineIds) partialWhere.pipelineId = { in: pipelineIds };
  if (managerIds) partialWhere.responsibleManagerId = { in: managerIds };
  if (bitrixLeadIdsFromSources) {
    partialWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
  }
  const openPartials = await prisma.salesLead.findMany({
    where: partialWhere,
    select: { responsibleManagerId: true, price: true },
  });
  for (const d of openPartials) {
    const mId = d.responsibleManagerId;
    if (!mId) continue;
    const cur = ensure(mId);
    cur.qualifiedLeadCount += 1;
    cur.salesCount += 1;
    cur.revenue += d.price || 0;
  }

  // 3) Konversiya = sotuv / lid × 100 (Vision'da sifatli lid kontseptsiyasi yo'q)
  for (const [, v] of map) {
    v.conversionRate =
      v.leadCount > 0 ? (v.salesCount / v.leadCount) * 100 : 0;
    v.conversionRate = Math.round(v.conversionRate * 10) / 10;
  }

  return map;
};

// Bitrix-based KPI hisoblash:
//   Lid soni         — Lead jadvalidagi barcha leadlar (davrda yaratilgan)
//   Kval lid soni    — isConverted = true (deal'ga o'tgan)
//   Kval lid foizi   — qualified / total * 100
//   Sotuv soni       — SalesLead (deal) isSale = true, davrda yopilgan
//   Konversiya       — sotuv / kval lid × 100
//   Umumiy tushum    — deal price yig'indisi
//   O'rtacha chek    — tushum / sotuv
const computePeriodKpis = async (
  companyId: string,
  dateRange: { gte?: Date; lte?: Date } | null,
  pipelineIds: number[] | null = null,
  managerIds: string[] | null = null,
  leadIdsFromPipelines: number[] | null = null,
  sourceIds: string[] | null = null,
  bitrixLeadIdsFromSources: number[] | null = null
) => {
  // Leadlar (davrda yaratilgan)
  const leadWhere: Record<string, unknown> = { companyId };
  if (dateRange) leadWhere.dateCreate = dateRange;
  if (managerIds) leadWhere.responsibleManagerId = { in: managerIds };
  if (leadIdsFromPipelines) leadWhere.bitrixLeadId = { in: leadIdsFromPipelines };
  if (sourceIds) leadWhere.sourceId = { in: sourceIds };
  const leadAgg = await prisma.lead.findMany({
    where: leadWhere,
    select: { isConverted: true },
  });
  const leadCount = leadAgg.length;
  // Qual lid = bu davrda yakunlangan (won + lost) deallar — yangi to'g'ri logika
  const closedW: Record<string, unknown> = {
    companyId,
    semanticId: { in: ["S", "F"] },
  };
  if (dateRange) closedW.closedAt = dateRange;
  if (pipelineIds) closedW.pipelineId = { in: pipelineIds };
  if (managerIds) closedW.responsibleManagerId = { in: managerIds };
  if (bitrixLeadIdsFromSources) {
    closedW.originalLeadId = { in: bitrixLeadIdsFromSources };
  }
  const qualifiedLeadCount = await prisma.salesLead.count({ where: closedW });
  const qualifiedLeadRate =
    leadCount > 0 ? (qualifiedLeadCount / leadCount) * 100 : 0;

  // Sotuvlar (davrda yopilgan won deallar + isPartialPayment true bo'lganlari)
  // Won — closedAt davr ichida
  const wonWhere: Record<string, unknown> = { companyId, isSale: true };
  if (dateRange) wonWhere.closedAt = dateRange;
  if (pipelineIds) wonWhere.pipelineId = { in: pipelineIds };
  if (managerIds) wonWhere.responsibleManagerId = { in: managerIds };
  if (bitrixLeadIdsFromSources) {
    wonWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
  }
  const wonRows = await prisma.salesLead.findMany({
    where: wonWhere,
    select: { price: true, leadId: true },
  });
  // Partial payment — faqat ochiq/ketayotgan (won va lost allaqachon sanalgan)
  // closedAt bo'lmasa leadCreatedAt bo'yicha davr
  const partialWhere: Record<string, unknown> = {
    companyId,
    isPartialPayment: true,
    semanticId: { notIn: ["S", "F"] },
  };
  if (dateRange) partialWhere.leadCreatedAt = dateRange;
  if (pipelineIds) partialWhere.pipelineId = { in: pipelineIds };
  if (managerIds) partialWhere.responsibleManagerId = { in: managerIds };
  if (bitrixLeadIdsFromSources) {
    partialWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
  }
  const partialRows = await prisma.salesLead.findMany({
    where: partialWhere,
    select: { price: true, leadId: true },
  });
  // Dedup (id set)
  const ids = new Set<number>();
  const combined: Array<{ price: number }> = [];
  for (const r of [...wonRows, ...partialRows]) {
    if (ids.has(r.leadId)) continue;
    ids.add(r.leadId);
    combined.push({ price: cleanPrice(r.price) });
  }
  const salesCount = combined.length;
  const totalRevenue = combined.reduce((s, r) => s + r.price, 0);

  const conversionRate =
    qualifiedLeadCount > 0 ? (salesCount / qualifiedLeadCount) * 100 : 0;
  // O'rtacha chek — MIN_AVG_CHECK_AMOUNT dan past summali sotuvlar e'tibordan
  // chiqariladi (test/"mambit" tipidagi mayda sotuvlar avgCheck'ni buzmasligi uchun).
  const avgCheck = computeAvgCheck(combined.map((r) => r.price));

  // Qisman to'lov — closed + open, leadId bo'yicha dedup
  const partialClosedWhere: Record<string, unknown> = {
    companyId,
    isPartialPayment: true,
    semanticId: { in: ["S", "F"] },
  };
  if (dateRange) partialClosedWhere.closedAt = dateRange;
  if (pipelineIds) partialClosedWhere.pipelineId = { in: pipelineIds };
  if (managerIds) partialClosedWhere.responsibleManagerId = { in: managerIds };
  if (bitrixLeadIdsFromSources) {
    partialClosedWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
  }
  const partialClosedRows = await prisma.salesLead.findMany({
    where: partialClosedWhere,
    select: { leadId: true, price: true },
  });

  const partialOpenWhere: Record<string, unknown> = {
    companyId,
    isPartialPayment: true,
    semanticId: { notIn: ["S", "F"] },
  };
  if (dateRange) partialOpenWhere.leadCreatedAt = dateRange;
  if (pipelineIds) partialOpenWhere.pipelineId = { in: pipelineIds };
  if (managerIds) partialOpenWhere.responsibleManagerId = { in: managerIds };
  if (bitrixLeadIdsFromSources) {
    partialOpenWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
  }
  const partialOpenRows = await prisma.salesLead.findMany({
    where: partialOpenWhere,
    select: { leadId: true, price: true },
  });

  const partialIds = new Set<number>();
  let partialPaymentCount = 0;
  let partialPaymentRevenue = 0;
  for (const r of [...partialClosedRows, ...partialOpenRows]) {
    if (partialIds.has(r.leadId)) continue;
    partialIds.add(r.leadId);
    partialPaymentCount += 1;
    partialPaymentRevenue += cleanPrice(r.price);
  }

  return {
    leadCount,
    qualifiedLeadCount,
    qualifiedLeadRate: Math.round(qualifiedLeadRate * 10) / 10,
    salesCount,
    totalRevenue,
    avgCheck: Math.round(avgCheck),
    conversionRate: Math.round(conversionRate * 10) / 10,
    partialPaymentCount,
    partialPaymentRevenue,
  };
};

// Query paramdagi pipelineIds ni parseqilib beradi ("0,50,64" → [0,50,64])
const parsePipelineIds = (raw: unknown): number[] | null => {
  if (!raw || typeof raw !== "string") return null;
  const ids = raw
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => !Number.isNaN(n));
  return ids.length > 0 ? ids : null;
};

const parseManagerIds = (raw: unknown): string[] | null => {
  if (!raw || typeof raw !== "string") return null;
  const ids = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return ids.length > 0 ? ids : null;
};

// Pipeline filter aktiv bo'lganda Lead jadvalida qaysi bitrixLeadId larga
// filter qo'yilishi kerakligini SalesLead.originalLeadId orqali aniqlaydi.
const resolveLeadIdsForPipelines = async (
  companyId: string,
  pipelineIds: number[]
): Promise<number[]> => {
  const rows = await prisma.salesLead.findMany({
    where: {
      companyId,
      pipelineId: { in: pipelineIds },
      originalLeadId: { not: null },
    },
    select: { originalLeadId: true },
    distinct: ["originalLeadId"],
  });
  return rows
    .map((r) => r.originalLeadId)
    .filter((v): v is number => v !== null);
};

export const getSalesOverview = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = req.companyId!;
    const period = (req.query.period as string) || "month";
    const dateFrom = req.query.dateFrom as string | undefined;
    const dateTo = req.query.dateTo as string | undefined;
    const pipelineIds = parsePipelineIds(req.query.pipelineIds);
    const managerIds = parseManagerIds(req.query.managerIds);
    const sourceIds = parseSourceIds(req.query.sourceIds);

    const dateRange = getDateRange(period, dateFrom, dateTo);

    // Pipeline filter aktiv bo'lsa, Lead jadvalida filter qilish uchun
    // shu pipeline(lar)dagi dealarning bitrixLeadId to'plamini olamiz.
    const leadBitrixIdsFromPipelines = pipelineIds
      ? await resolveLeadIdsForPipelines(companyId, pipelineIds)
      : null;

    // Source filter aktiv bo'lsa, deal queries uchun originalLeadId filter
    const bitrixLeadIdsFromSources = sourceIds
      ? await resolveBitrixLeadIdsForSources(companyId, sourceIds)
      : null;

    // Menejerlar ro'yxati (nom, rol uchun) — faqat faol menejerlar
    const allManagers = await prisma.manager.findMany({
      where: { companyId, isActive: true },
      select: { id: true, name: true, role: true, isActive: true },
    });

    // ─── 1) LEADS: davrda yaratilgan lidlar ───
    // LEADS — Lead jadvalidan (Bitrix leads)
    const leadWhere: Record<string, unknown> = { companyId };
    if (dateRange) leadWhere.dateCreate = dateRange;
    if (managerIds) leadWhere.responsibleManagerId = { in: managerIds };
    if (sourceIds) leadWhere.sourceId = { in: sourceIds };
    // Pipeline filter: shu pipelinelardagi dealarning bitrixLeadId to'plami
    if (leadBitrixIdsFromPipelines) {
      leadWhere.bitrixLeadId = { in: leadBitrixIdsFromPipelines };
    }

    const leadRows = await prisma.lead.findMany({
      where: leadWhere,
      select: {
        bitrixLeadId: true,
        isConverted: true,
        dateCreate: true,
        responsibleManagerId: true,
      },
    });
    let leadCount = leadRows.length;

    // AmoCRM rejim aniqlash: AmoCredential bor bo'lsa → har doim SalesLead'dan.
    // Bitrix rejim: faqat Lead jadvali bo'sh bo'lsa fallback.
    const hasAmoCredential = await prisma.amoCredential.findUnique({
      where: { companyId },
      select: { id: true },
    });
    if (hasAmoCredential || leadCount === 0) {
      const slLeadWhere: Record<string, unknown> = { companyId };
      if (dateRange) slLeadWhere.leadCreatedAt = dateRange;
      if (pipelineIds) slLeadWhere.pipelineId = { in: pipelineIds };
      if (managerIds) slLeadWhere.responsibleManagerId = { in: managerIds };
      if (bitrixLeadIdsFromSources) {
        slLeadWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
      }
      leadCount = await prisma.salesLead.count({ where: slLeadWhere });
    }

    // QUAL LID = bu davrda yakunlangan barcha deallar (won + lost).
    // Bitrix: semanticId IN ("S","F"); AmoCRM: closedAt IS NOT NULL (semanticId yo'q)
    const closedWhereOv: Record<string, unknown> = { companyId };
    if (dateRange) {
      closedWhereOv.closedAt = dateRange;
    } else {
      closedWhereOv.closedAt = { not: null };
    }
    if (pipelineIds) closedWhereOv.pipelineId = { in: pipelineIds };
    if (managerIds) closedWhereOv.responsibleManagerId = { in: managerIds };
    if (bitrixLeadIdsFromSources) {
      closedWhereOv.originalLeadId = { in: bitrixLeadIdsFromSources };
    }
    const qualifiedLeadCount = await prisma.salesLead.count({
      where: closedWhereOv,
    });
    const qualifiedLeadRate =
      leadCount > 0 ? (qualifiedLeadCount / leadCount) * 100 : 0;

    // SALES — SalesLead (deal) isSale=true, paymentDate (AmoCRM) || closedAt (Bitrix)
    const salesWhere: Record<string, unknown> = { companyId, isSale: true };
    if (pipelineIds) salesWhere.pipelineId = { in: pipelineIds };
    if (managerIds) salesWhere.responsibleManagerId = { in: managerIds };
    if (bitrixLeadIdsFromSources) {
      salesWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
    }
    if (dateRange) {
      salesWhere.OR = [
        { paymentDate: dateRange },
        { AND: [{ paymentDate: null }, { closedAt: dateRange }] },
      ];
    }

    const wonSaleRows = await prisma.salesLead.findMany({
      where: salesWhere,
      select: {
        leadId: true,
        price: true,
        closedAt: true,
        paymentDate: true,
        leadCreatedAt: true,
        responsibleManagerId: true,
      },
    });

    // Qisman to'lov — ochiq (notIn S/F) va davr ichida yaratilgan
    const partialSaleWhere: Record<string, unknown> = {
      companyId,
      isPartialPayment: true,
      semanticId: { notIn: ["S", "F"] },
    };
    if (dateRange) partialSaleWhere.leadCreatedAt = dateRange;
    if (pipelineIds) partialSaleWhere.pipelineId = { in: pipelineIds };
    if (managerIds) partialSaleWhere.responsibleManagerId = { in: managerIds };
    if (bitrixLeadIdsFromSources) {
      partialSaleWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
    }
    const partialSaleRows = await prisma.salesLead.findMany({
      where: partialSaleWhere,
      select: {
        leadId: true,
        price: true,
        closedAt: true,
        paymentDate: true,
        leadCreatedAt: true,
        responsibleManagerId: true,
      },
    });

    // Dedup won + partial
    const saleIds = new Set<number>();
    const saleRows: typeof wonSaleRows = [];
    for (const r of [...wonSaleRows, ...partialSaleRows]) {
      if (saleIds.has(r.leadId)) continue;
      saleIds.add(r.leadId);
      saleRows.push(r);
    }
    const salesCount = saleRows.length;
    const totalRevenue = saleRows.reduce((sum, r) => sum + cleanPrice(r.price), 0);

    // Konversiya: avval qual lidga (Bitrix mantiq), bo'lmasa jami lidga (AmoCRM)
    const _convBaseOv = qualifiedLeadCount > 0 ? qualifiedLeadCount : leadCount;
    const conversionRate =
      _convBaseOv > 0 ? (salesCount / _convBaseOv) * 100 : 0;
    // O'rtacha chek — MIN_AVG_CHECK_AMOUNT dan past summali sotuvlar
    // (test/"mambit" tipidagi mayda sotuvlar) e'tiborga olinmaydi.
    // Bu faqat avgCheck'ga ta'sir qiladi, totalRevenue va salesCount o'zgarmaydi.
    const avgCheck = computeAvgCheck(saleRows.map((r) => r.price));

    // ─── Qisman to'lov KPI: davr ichida isPartialPayment=true bo'lgan dealar ───
    // Closed (won/lost) va open holatlarini birga sanaymiz (dedup leadId bo'yicha).
    // Closed: closedAt davrda. Open: leadCreatedAt davrda.
    const partialClosedWhere: Record<string, unknown> = {
      companyId,
      isPartialPayment: true,
      semanticId: { in: ["S", "F"] },
    };
    if (dateRange) partialClosedWhere.closedAt = dateRange;
    if (pipelineIds) partialClosedWhere.pipelineId = { in: pipelineIds };
    if (managerIds)
      partialClosedWhere.responsibleManagerId = { in: managerIds };
    if (bitrixLeadIdsFromSources) {
      partialClosedWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
    }
    const partialClosedRows = await prisma.salesLead.findMany({
      where: partialClosedWhere,
      select: { leadId: true, price: true },
    });

    const partialOpenWhere: Record<string, unknown> = {
      companyId,
      isPartialPayment: true,
      semanticId: { notIn: ["S", "F"] },
    };
    if (dateRange) partialOpenWhere.leadCreatedAt = dateRange;
    if (pipelineIds) partialOpenWhere.pipelineId = { in: pipelineIds };
    if (managerIds)
      partialOpenWhere.responsibleManagerId = { in: managerIds };
    if (bitrixLeadIdsFromSources) {
      partialOpenWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
    }
    const partialOpenRows = await prisma.salesLead.findMany({
      where: partialOpenWhere,
      select: { leadId: true, price: true },
    });

    const partialIds = new Set<number>();
    let partialPaymentCount = 0;
    let partialPaymentRevenue = 0;
    for (const r of [...partialClosedRows, ...partialOpenRows]) {
      if (partialIds.has(r.leadId)) continue;
      partialIds.add(r.leadId);
      partialPaymentCount += 1;
      partialPaymentRevenue += r.price || 0;
    }

    // ─── PROGNOZ: davr oxirigacha kunlik tempga asoslangan proyeksiya ───
    let forecast: {
      projectedSales: number;
      projectedRevenue: number;
      planTarget: number | null;
      fulfillmentPct: number | null;
      daysElapsed: number;
      totalDays: number;
      remainingDays: number;
      avgDailySales: number;
      avgDailyRevenue: number;
      planType: "daily" | "weekly" | "monthly" | null;
    } | null = null;
    if (dateRange?.gte && dateRange?.lte) {
      const DAY = 1000 * 60 * 60 * 24;
      // Davr oxiri — period turiga qarab (hisobotli emas, REAL oxir)
      let periodEnd = dateRange.lte;
      let planType: "daily" | "weekly" | "monthly" | null = null;
      if (period === "month") {
        const gy = dateRange.gte.getUTCFullYear();
        const gm = dateRange.gte.getUTCMonth();
        const lastDay = new Date(Date.UTC(gy, gm + 1, 0)).getUTCDate();
        periodEnd = tashkentEndOfDay(gy, gm + 1, lastDay);
        planType = "monthly";
      } else if (period === "week") {
        const start = dateRange.gte;
        const sunday = new Date(start.getTime() + 6 * DAY);
        periodEnd = tashkentEndOfDay(
          sunday.getUTCFullYear(),
          sunday.getUTCMonth() + 1,
          sunday.getUTCDate()
        );
        planType = "weekly";
      } else if (period === "today") {
        planType = "daily";
      }

      const tNowMs = nowInTashkent().getTime();
      const elapsedMs = Math.max(1, tNowMs - dateRange.gte.getTime());
      const totalMs = Math.max(elapsedMs, periodEnd.getTime() - dateRange.gte.getTime());
      const daysElapsed = Math.max(1, Math.ceil(elapsedMs / DAY));
      const totalDays = Math.max(daysElapsed, Math.ceil(totalMs / DAY));
      const remainingDays = Math.max(0, totalDays - daysElapsed);

      const avgDailySales = salesCount / daysElapsed;
      const avgDailyRevenue = totalRevenue / daysElapsed;
      const projectedSales = Math.round(avgDailySales * totalDays);
      const projectedRevenue = Math.round(avgDailyRevenue * totalDays);

      let planTarget: number | null = null;
      if (planType) {
        const plan = await prisma.salesPlan.findUnique({
          where: { companyId_type: { companyId, type: planType } },
        }).catch(() => null);
        planTarget = plan?.target ?? null;
      }
      const fulfillmentPct =
        planTarget && planTarget > 0
          ? Math.round((projectedSales / planTarget) * 1000) / 10
          : null;

      forecast = {
        projectedSales,
        projectedRevenue,
        planTarget,
        fulfillmentPct,
        daysElapsed,
        totalDays,
        remainingDays,
        avgDailySales: Math.round(avgDailySales * 10) / 10,
        avgDailyRevenue: Math.round(avgDailyRevenue),
        planType,
      };
    }

    // ─── 3) SALES CYCLE: leadCreatedAt → paymentDate||closedAt ───
    // Outlier'lar (juda eski lidlar bir kunda yopilsa) o'rtachani buzadi.
    // Shuning uchun MEDIAN + IQR-trimmed mean ishlatamiz — typical cycle uchun.
    const cycleDays: number[] = [];
    const DAY_MS = 1000 * 60 * 60 * 24;
    for (const s of saleRows) {
      if (!s.leadCreatedAt) continue;
      const endDate = (s as any).paymentDate || s.closedAt;
      if (!endDate) continue;
      const diffMs = endDate.getTime() - s.leadCreatedAt.getTime();
      cycleDays.push(Math.max(diffMs / DAY_MS, 0));
    }
    cycleDays.sort((a, b) => a - b);
    const n = cycleDays.length;
    const round1 = (x: number) => Math.round(x * 10) / 10;
    let medianDays = 0;
    let trimmedAvgDays = 0;
    if (n > 0) {
      medianDays = n % 2 === 0
        ? (cycleDays[n / 2 - 1] + cycleDays[n / 2]) / 2
        : cycleDays[Math.floor(n / 2)];
      // IQR (P25-P75) ichidagi qiymatlardan trimmed mean — outlier'sizroq
      const p25 = cycleDays[Math.floor(n * 0.25)];
      const p75 = cycleDays[Math.floor(n * 0.75)];
      const trimmed = cycleDays.filter((d) => d >= p25 && d <= p75);
      trimmedAvgDays = trimmed.length > 0
        ? trimmed.reduce((a, b) => a + b, 0) / trimmed.length
        : medianDays;
    }
    const cycle = {
      // avgDays endi MEDIANga teng — UI/dashboardlar buni "typical cycle" sifatida ishlatadi
      avgDays: round1(medianDays),
      medianDays: round1(medianDays),
      trimmedAvgDays: round1(trimmedAvgDays),
      rawAvgDays: n > 0 ? round1(cycleDays.reduce((a, b) => a + b, 0) / n) : 0,
      minDays: n > 0 ? round1(cycleDays[0]) : 0,
      maxDays: n > 0 ? round1(cycleDays[n - 1]) : 0,
      sampleCount: n,
    };

    // ─── TIME TO CONTACT: leadCreatedAt → firstContactAt (shu davrda yaratilgan lidlar) ─
    // AmoCRM rejimida SalesLead.leadId, Bitrix rejimida Lead.bitrixLeadId
    let leadIdsInRange: number[];
    if (hasAmoCredential) {
      const slLeadWhere2: Record<string, unknown> = { companyId };
      if (dateRange) slLeadWhere2.leadCreatedAt = dateRange;
      if (pipelineIds) slLeadWhere2.pipelineId = { in: pipelineIds };
      if (managerIds) slLeadWhere2.responsibleManagerId = { in: managerIds };
      const slLeads = await prisma.salesLead.findMany({
        where: slLeadWhere2,
        select: { leadId: true },
      });
      leadIdsInRange = slLeads.map((l) => l.leadId);
    } else {
      leadIdsInRange = leadRows.map((l) => l.bitrixLeadId);
    }
    const contactAudios = leadIdsInRange.length > 0
      ? await prisma.audioFile.findMany({
          where: {
            companyId,
            leadId: { in: leadIdsInRange },
            firstContactAt: { not: null },
            leadCreatedAt: { not: null },
          },
          select: { leadId: true, leadCreatedAt: true, firstContactAt: true },
        })
      : [];

    // Har lid uchun eng erta aloqa
    const firstContactByLead = new Map<number, { created: Date; first: Date }>();
    for (const a of contactAudios) {
      if (a.leadId == null || !a.firstContactAt || !a.leadCreatedAt) continue;
      const prev = firstContactByLead.get(a.leadId);
      if (!prev || a.firstContactAt < prev.first) {
        firstContactByLead.set(a.leadId, {
          created: a.leadCreatedAt,
          first: a.firstContactAt,
        });
      }
    }
    const contactGapsHrs: number[] = [];
    for (const v of firstContactByLead.values()) {
      const diffMs = v.first.getTime() - v.created.getTime();
      if (diffMs >= 0) contactGapsHrs.push(diffMs / 3_600_000);
    }
    const timeToContact = {
      avgHours: contactGapsHrs.length > 0
        ? Math.round((contactGapsHrs.reduce((a, b) => a + b, 0) / contactGapsHrs.length) * 10) / 10
        : 0,
      totalLeadsCount: leadCount,
      contactedLeadsCount: firstContactByLead.size,
    };

    // ─── 4) MENEJERLAR BO'YICHA — joriy va oldingi davr ───
    const prevRange = getPreviousRange(period, dateRange);
    const [currentMgrMap, prevMgrMap] = await Promise.all([
      computeByManagerMap(
        companyId,
        dateRange,
        pipelineIds,
        managerIds,
        sourceIds,
        bitrixLeadIdsFromSources,
        leadBitrixIdsFromPipelines
      ),
      prevRange
        ? computeByManagerMap(
            companyId,
            prevRange,
            pipelineIds,
            managerIds,
            sourceIds,
            bitrixLeadIdsFromSources,
            leadBitrixIdsFromPipelines
          )
        : Promise.resolve(new Map<string, ManagerStats>()),
    ]);

    const involvedManagerIds = new Set<string>([...currentMgrMap.keys()]);
    const byManager = [...involvedManagerIds]
      .map((mId) => {
        const mgr = allManagers.find((m) => m.id === mId);
        if (!mgr) return null; // inactive yoki o'chirilgan menejer — "Noma'lum"ni ko'rsatmaymiz
        const cur = currentMgrMap.get(mId)!;
        const prev = prevMgrMap.get(mId);
        const salesShare = salesCount > 0 ? (cur.salesCount / salesCount) * 100 : 0;
        return {
          managerId: mId,
          managerName: mgr.name,
          role: mgr.role || null,
          leadCount: cur.leadCount,
          qualifiedLeadCount: cur.qualifiedLeadCount,
          salesCount: cur.salesCount,
          revenue: cur.revenue,
          conversionRate: cur.conversionRate,
          salesSharePercent: Math.round(salesShare * 10) / 10,
          previous: prev
            ? {
                leadCount: prev.leadCount,
                qualifiedLeadCount: prev.qualifiedLeadCount,
                salesCount: prev.salesCount,
                revenue: prev.revenue,
                conversionRate: prev.conversionRate,
              }
            : null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.salesCount - a.salesCount);

    // ─── 4b) SALES BY DATE — kunlik trend (manager detail line chart uchun) ──
    const trendSaleWhere: Record<string, unknown> = { companyId, isSale: true };
    if (pipelineIds) trendSaleWhere.pipelineId = { in: pipelineIds };
    if (managerIds) trendSaleWhere.responsibleManagerId = { in: managerIds };
    if (bitrixLeadIdsFromSources) trendSaleWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
    if (dateRange) {
      trendSaleWhere.OR = [
        { paymentDate: dateRange },
        { AND: [{ paymentDate: null }, { closedAt: dateRange }] },
      ];
    }
    const trendDeals = await prisma.salesLead.findMany({
      where: trendSaleWhere,
      select: { paymentDate: true, closedAt: true, price: true },
    });
    const dayMap = new Map<string, { count: number; amount: number }>();
    for (const d of trendDeals) {
      const dt = d.paymentDate || d.closedAt;
      if (!dt) continue;
      const day = dt.toISOString().slice(0, 10);
      const cur = dayMap.get(day) || { count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += cleanPrice(d.price);
      dayMap.set(day, cur);
    }
    const salesByDate = Array.from(dayMap.entries())
      .map(([date, v]) => ({ date, count: v.count, amount: Math.round(v.amount) }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // ─── 5) OLDINGI DAVR KPI — trader-style delta ─────────────────────
    const prevLeadIdsFromPipelines = pipelineIds
      ? leadBitrixIdsFromPipelines
      : null;
    const previousKpis = prevRange
      ? await computePeriodKpis(
          companyId,
          prevRange,
          pipelineIds,
          managerIds,
          prevLeadIdsFromPipelines,
          sourceIds,
          bitrixLeadIdsFromSources
        )
      : null;

    // ─── 6) LID holati breakdown (Lead statusi bo'yicha) ──────────────
    const leadStatusRows = await prisma.lead.groupBy({
      by: ["statusName"],
      where: (() => {
        const w: Record<string, unknown> = { companyId };
        if (dateRange) w.dateCreate = dateRange;
        if (managerIds) w.responsibleManagerId = { in: managerIds };
        if (sourceIds) w.sourceId = { in: sourceIds };
        if (leadBitrixIdsFromPipelines)
          w.bitrixLeadId = { in: leadBitrixIdsFromPipelines };
        return w;
      })(),
      _count: { bitrixLeadId: true },
      orderBy: { _count: { bitrixLeadId: "desc" } },
    });
    const leadBreakdown = leadStatusRows.map((r) => ({
      name: r.statusName || "Noma'lum",
      count: r._count.bitrixLeadId,
    }));

    // ─── 7) Rad etish sabablari ────────────────────────────────────────
    // Faqat Lead custom field "Rad etish sabablari" (Bitrix UF_CRM_1755759759770):
    // "Telefonni ko'tarmadi", "DUBL", "Xato raqam" va hokazo.
    // Stage nomlaridan emas — sync-bitrix-leads.js enumeration ID→label map qiladi.
    const leadRejectRows = await prisma.lead.groupBy({
      by: ["rejectReasonName"],
      where: (() => {
        const w: Record<string, unknown> = {
          companyId,
          statusId: "JUNK",
          rejectReasonName: { not: null },
        };
        if (dateRange) w.dateCreate = dateRange;
        if (managerIds) w.responsibleManagerId = { in: managerIds };
        if (sourceIds) w.sourceId = { in: sourceIds };
        if (leadBitrixIdsFromPipelines)
          w.bitrixLeadId = { in: leadBitrixIdsFromPipelines };
        return w;
      })(),
      _count: { bitrixLeadId: true },
      orderBy: { _count: { bitrixLeadId: "desc" } },
    });

    const rejectionBreakdown = leadRejectRows
      .filter((r) => r.rejectReasonName && r._count.bitrixLeadId > 0)
      .map((r) => ({
        name: r.rejectReasonName as string,
        count: r._count.bitrixLeadId,
      }));

    success(res, {
      period: {
        key: period,
        from: dateRange?.gte?.toISOString() || null,
        to: dateRange?.lte?.toISOString() || null,
      },
      kpis: {
        leadCount,
        qualifiedLeadCount,
        qualifiedLeadRate: Math.round(qualifiedLeadRate * 10) / 10,
        salesCount,
        conversionRate: Math.round(conversionRate * 10) / 10,
        totalRevenue,
        avgCheck: Math.round(avgCheck),
        partialPaymentCount,
        partialPaymentRevenue,
      },
      forecast,
      previousKpis,
      previousPeriod: prevRange
        ? {
            from: prevRange.gte?.toISOString() || null,
            to: prevRange.lte?.toISOString() || null,
          }
        : null,
      cycle,
      timeToContact,
      byManager,
      salesByDate,
      leadBreakdown,
      rejectionBreakdown,
    });
  } catch (err) {
    console.error("Sales overview error:", err);
    error(res, "Sotuv statistikasini olishda xatolik");
  }
};

// ── Источник (Lead sources) ro'yxati — Sales filter uchun ─────────────
export const getSalesSources = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const companyId = req.companyId!;

    // AmoCRM rejim — manbalar SalesLead.leadTags'dan (vergul bilan ajratilgan tag list)
    const hasAmoCred = await prisma.amoCredential.findUnique({
      where: { companyId },
      select: { id: true },
    });
    if (hasAmoCred) {
      const slLeads = await prisma.salesLead.findMany({
        where: { companyId, leadTags: { not: null } },
        select: { leadTags: true },
      });
      const counts = new Map<string, number>();
      for (const sl of slLeads) {
        if (!sl.leadTags) continue;
        const tags = sl.leadTags
          .split(",")
          .map((t) => t.trim())
          .filter((t) => t.length > 0);
        for (const t of tags) counts.set(t, (counts.get(t) || 0) + 1);
      }
      const sources = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([name, leadCount]) => ({ id: name, name, leadCount }));
      success(res, { sources });
      return;
    }

    // Bitrix rejim
    const sourceMap = await getSourceMap();
    const rows = await prisma.lead.groupBy({
      by: ["sourceId"],
      where: { companyId },
      _count: { bitrixLeadId: true },
      orderBy: { _count: { bitrixLeadId: "desc" } },
    });
    const sources = rows
      .filter((r) => r.sourceId)
      .map((r) => ({
        id: r.sourceId!,
        name: sourceMap.get(r.sourceId!) || r.sourceId!,
        leadCount: r._count.bitrixLeadId,
      }));
    success(res, { sources });
  } catch (err) {
    console.error("Sales sources error:", err);
    error(res, "Manbalarni olishda xatolik");
  }
};

// ── Pipelines (voronkalar) ro'yxati — Sales filter uchun ──────────────
export const getPipelines = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const companyId = req.companyId!;
    const rows = await prisma.salesLead.groupBy({
      by: ["pipelineId", "pipelineName"],
      where: { companyId, pipelineId: { not: null }, pipelineName: { not: null } },
      _count: { leadId: true },
      orderBy: { _count: { leadId: "desc" } },
    });
    // Bitta pipelineId uchun bir nechta nom bo'lishi mumkin (eski/nullli yozuvlar) —
    // har pipelineId uchun eng ko'p deal soniga ega nomni canonical deb olamiz.
    const byId = new Map<number, { name: string; dealCount: number }>();
    for (const r of rows) {
      if (r.pipelineId == null || !r.pipelineName) continue;
      const cur = byId.get(r.pipelineId);
      if (!cur || r._count.leadId > cur.dealCount) {
        byId.set(r.pipelineId, { name: r.pipelineName, dealCount: r._count.leadId });
      } else {
        cur.dealCount += r._count.leadId;
      }
    }
    const pipelines = [...byId.entries()]
      .map(([id, v]) => ({ id, name: v.name, dealCount: v.dealCount }))
      .sort((a, b) => b.dealCount - a.dealCount);
    success(res, { pipelines });
  } catch (err) {
    console.error("Pipelines error:", err);
    error(res, "Voronkalarni olishda xatolik");
  }
};

// ── Menejerlar Sotuv paneli uchun ma'lumotlar ──────────────────────────
// Har menejer uchun: sifatli lid, konversiya, sotuv, tushum, overall score,
// sparkline (kunlik sotuv), funnel (lid → sifatli → sotuv).
export const getManagersSales = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const companyId = req.companyId!;
    const period = (req.query.period as string) || "month";
    const dateFrom = req.query.dateFrom as string | undefined;
    const dateTo = req.query.dateTo as string | undefined;
    const pipelineIds = parsePipelineIds(req.query.pipelineIds);
    const managerFilterIds = parseManagerIds(req.query.managerIds);
    const sourceIds = parseSourceIds(req.query.sourceIds);
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    const dateRange = getDateRange(period, dateFrom, dateTo);

    // Source filter — tegishli Lead.bitrixLeadId to'plami orqali deal'larni cheklaymiz
    const bitrixLeadIdsFromSources = sourceIds
      ? await resolveBitrixLeadIdsForSources(companyId, sourceIds)
      : null;

    // Pipeline filter: Bitrix Lead jadvalida pipelineId yo'q, shu sabab
    // shu pipeline'lardagi SalesLead.originalLeadId to'plamini olib, Lead.bitrixLeadId
    // filteri sifatida ishlatamiz (AmoCRM rejimida bevosita SalesLead.pipelineId).
    const leadBitrixIdsFromPipelines = pipelineIds
      ? await resolveLeadIdsForPipelines(companyId, pipelineIds)
      : null;

    const managers = await prisma.manager.findMany({
      where: {
        companyId,
        ...(managerFilterIds ? { id: { in: managerFilterIds } } : {}),
        ...(search
          ? { name: { contains: search, mode: "insensitive" as const } }
          : {}),
      },
      select: { id: true, name: true, role: true, photoUrl: true, isActive: true },
    });

    // Leadlar — AmoCRM rejimida SalesLead (har bir lid = SalesLead),
    // Bitrix rejimida Lead jadvalidan
    const hasAmoCred = await prisma.amoCredential.findUnique({
      where: { companyId },
      select: { id: true },
    });
    let leads: Array<{ responsibleManagerId: string | null; isConverted: boolean }>;
    if (hasAmoCred) {
      const leadW: Record<string, unknown> = { companyId };
      if (dateRange) leadW.leadCreatedAt = dateRange;
      if (pipelineIds) leadW.pipelineId = { in: pipelineIds };
      if (managerFilterIds) leadW.responsibleManagerId = { in: managerFilterIds };
      const sLeads = await prisma.salesLead.findMany({
        where: leadW,
        select: { responsibleManagerId: true },
      });
      leads = sLeads.map((l) => ({
        responsibleManagerId: l.responsibleManagerId,
        isConverted: false,
      }));
    } else {
      const leadWhere: Record<string, unknown> = { companyId };
      if (dateRange) leadWhere.dateCreate = dateRange;
      if (managerFilterIds) leadWhere.responsibleManagerId = { in: managerFilterIds };
      if (sourceIds) leadWhere.sourceId = { in: sourceIds };
      // Pipeline filter Bitrix Lead'larga — bitrixLeadId to'plami orqali
      if (leadBitrixIdsFromPipelines) {
        leadWhere.bitrixLeadId =
          leadBitrixIdsFromPipelines.length > 0
            ? { in: leadBitrixIdsFromPipelines }
            : { in: [-1] };
      }
      leads = await prisma.lead.findMany({
        where: leadWhere,
        select: { responsibleManagerId: true, isConverted: true },
      });
    }

    // Sotuvlar (closed won) — paymentDate (AmoCRM) yoki closedAt (Bitrix) bo'yicha,
    // overview/computeByManagerMap bilan bir xil mantiq.
    const saleWhere: Record<string, unknown> = {
      companyId,
      isSale: true,
    };
    if (dateRange) {
      saleWhere.OR = [
        { paymentDate: dateRange },
        { AND: [{ paymentDate: null }, { closedAt: dateRange }] },
      ];
    }
    if (pipelineIds) saleWhere.pipelineId = { in: pipelineIds };
    if (managerFilterIds) saleWhere.responsibleManagerId = { in: managerFilterIds };
    if (bitrixLeadIdsFromSources) {
      saleWhere.originalLeadId =
        bitrixLeadIdsFromSources.length > 0
          ? { in: bitrixLeadIdsFromSources }
          : { in: [-1] };
    }
    const wonSales = await prisma.salesLead.findMany({
      where: saleWhere,
      select: {
        responsibleManagerId: true,
        price: true,
        closedAt: true,
        leadId: true,
      },
    });

    // Qisman to'lov — ochiq (won/lost emas)
    const partialsWhere: Record<string, unknown> = {
      companyId,
      isPartialPayment: true,
      semanticId: { notIn: ["S", "F"] },
    };
    if (dateRange) partialsWhere.leadCreatedAt = dateRange;
    if (pipelineIds) partialsWhere.pipelineId = { in: pipelineIds };
    if (managerFilterIds)
      partialsWhere.responsibleManagerId = { in: managerFilterIds };
    if (bitrixLeadIdsFromSources) {
      partialsWhere.originalLeadId =
        bitrixLeadIdsFromSources.length > 0
          ? { in: bitrixLeadIdsFromSources }
          : { in: [-1] };
    }
    const partialSales = await prisma.salesLead.findMany({
      where: partialsWhere,
      select: {
        responsibleManagerId: true,
        price: true,
        leadCreatedAt: true,
        leadId: true,
      },
    });

    // Dedup
    const saleIdSet = new Set<number>();
    const sales: Array<{
      responsibleManagerId: string | null;
      price: number | null;
      closedAt: Date | null;
    }> = [];
    for (const r of wonSales) {
      if (saleIdSet.has(r.leadId)) continue;
      saleIdSet.add(r.leadId);
      sales.push({
        responsibleManagerId: r.responsibleManagerId,
        price: r.price,
        closedAt: r.closedAt,
      });
    }
    for (const r of partialSales) {
      if (saleIdSet.has(r.leadId)) continue;
      saleIdSet.add(r.leadId);
      sales.push({
        responsibleManagerId: r.responsibleManagerId,
        price: r.price,
        closedAt: r.leadCreatedAt, // ochiq partial — closedAt yo'q, sparkline'da leadCreatedAt ishlatamiz
      });
    }

    // Davrda yopilgan BARCHA deallar (won + lost) — konversiya uchun denominator
    // Shu davrda aktualno "tugallangan" ishlar: sotuv yoki rad.
    const closedWhere: Record<string, unknown> = {
      companyId,
      semanticId: { in: ["S", "F"] },
    };
    if (dateRange) closedWhere.closedAt = dateRange;
    if (pipelineIds) closedWhere.pipelineId = { in: pipelineIds };
    if (managerFilterIds) closedWhere.responsibleManagerId = { in: managerFilterIds };
    if (bitrixLeadIdsFromSources) {
      closedWhere.originalLeadId =
        bitrixLeadIdsFromSources.length > 0
          ? { in: bitrixLeadIdsFromSources }
          : { in: [-1] };
    }
    const closedDeals = await prisma.salesLead.findMany({
      where: closedWhere,
      select: { responsibleManagerId: true, isSale: true },
    });

    // Kunlik sotuv uchun davr chegaralari
    const rangeStart = dateRange?.gte || null;
    const rangeEnd = dateRange?.lte || new Date();
    const DAY_MS = 24 * 3600 * 1000;
    let dayKeys: string[] = [];
    if (rangeStart) {
      const startMs = rangeStart.getTime();
      const endMs = rangeEnd.getTime();
      const dayCount = Math.max(
        1,
        Math.ceil((endMs - startMs) / DAY_MS)
      );
      for (let i = 0; i < dayCount; i += 1) {
        const dt = new Date(startMs + i * DAY_MS);
        dayKeys.push(dt.toISOString().slice(0, 10));
      }
    }

    type MgrAgg = {
      leadCount: number;
      qualifiedLeadCount: number;
      salesCount: number;
      closedTotal: number; // bu davrda yopilgan barcha dealar (S+F)
      revenue: number;
      sparkline: Map<string, number>;
    };
    const agg = new Map<string, MgrAgg>();
    const ensure = (id: string): MgrAgg => {
      let v = agg.get(id);
      if (!v) {
        v = {
          leadCount: 0,
          qualifiedLeadCount: 0,
          salesCount: 0,
          closedTotal: 0,
          revenue: 0,
          sparkline: new Map(),
        };
        for (const k of dayKeys) v.sparkline.set(k, 0);
        agg.set(id, v);
      }
      return v;
    };

    for (const l of leads) {
      if (!l.responsibleManagerId) continue;
      const cur = ensure(l.responsibleManagerId);
      cur.leadCount += 1;
      if (l.isConverted) cur.qualifiedLeadCount += 1;
    }

    for (const s of sales) {
      if (!s.responsibleManagerId) continue;
      const cur = ensure(s.responsibleManagerId);
      cur.salesCount += 1;
      cur.revenue += s.price || 0;
      if (s.closedAt) {
        const key = s.closedAt.toISOString().slice(0, 10);
        if (cur.sparkline.has(key)) {
          cur.sparkline.set(key, (cur.sparkline.get(key) || 0) + 1);
        }
      }
    }

    for (const c of closedDeals) {
      if (!c.responsibleManagerId) continue;
      const cur = ensure(c.responsibleManagerId);
      cur.closedTotal += 1;
    }

    // Overall score: konversiya (50%) + share of total revenue (50%), 0–100
    const totalRevenue = sales.reduce((s, r) => s + cleanPrice(r.price), 0);
    // Bo'sh sparkline (ma'lumoti yo'q menejerlar uchun) — davr kunlariga 0
    const emptySparkline = dayKeys.map((date) => ({ date, count: 0 }));

    const rows = managers
      .map((m) => {
        const a = agg.get(m.id);
        // Qual lid = bu davrda yopilgan barcha deallar (won + lost).
        const qualForCard = a ? a.closedTotal : 0;
        const leadCount = a ? a.leadCount : 0;
        const salesCount = a ? a.salesCount : 0;
        const revenue = a ? a.revenue : 0;
        // Vision (AmoCRM) — sifatli lid kontseptsiyasi yo'q, konv = sotuv/lid
        const denomForConv = hasAmoCred ? leadCount : qualForCard;
        const conversion =
          denomForConv > 0 ? (salesCount / denomForConv) * 100 : 0;
        const revenueShare = totalRevenue > 0 ? (revenue / totalRevenue) * 100 : 0;
        const overallScore = Math.round(
          Math.min(100, conversion * 0.5 + revenueShare * 2.5)
        );
        const sparkline = a
          ? [...a.sparkline.entries()].map(([date, count]) => ({ date, count }))
          : emptySparkline;
        const hasData = leadCount > 0 || salesCount > 0 || qualForCard > 0;
        return {
          managerId: m.id,
          managerName: m.name,
          role: m.role,
          photoUrl: m.photoUrl,
          isActive: m.isActive,
          hasData,
          leadCount,
          qualifiedLeadCount: qualForCard,
          salesCount,
          revenue,
          conversionRate: Math.round(conversion * 10) / 10,
          overallScore,
          sparkline,
          funnel: {
            lead: leadCount,
            qualified: qualForCard,
            sale: salesCount,
          },
        };
      })
      // Sort: aktiv + ma'lumotli birinchi, keyin aktiv-bo'sh, oxirida arxiv
      .sort((a, b) => {
        const aRank = (a.isActive ? 0 : 2) + (a.hasData ? 0 : 1);
        const bRank = (b.isActive ? 0 : 2) + (b.hasData ? 0 : 1);
        if (aRank !== bRank) return aRank - bRank;
        return b.revenue - a.revenue;
      });

    success(res, {
      period: {
        key: period,
        from: dateRange?.gte?.toISOString() || null,
        to: dateRange?.lte?.toISOString() || null,
      },
      managers: rows,
    });
  } catch (err) {
    console.error("Managers sales error:", err);
    error(res, "Menejerlar sotuv statistikasini olishda xatolik");
  }
};

// ── Voronkalar Sotuv paneli — har pipeline uchun: lid, konversiya, sotuv,
// tushum, sparkline. Menejerlar paneli bilan bir xil tuzilma, lekin
// pipelineId bo'yicha guruhlangan.
export const getPipelinesSales = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const companyId = req.companyId!;
    const period = (req.query.period as string) || "month";
    const dateFrom = req.query.dateFrom as string | undefined;
    const dateTo = req.query.dateTo as string | undefined;
    const pipelineIds = parsePipelineIds(req.query.pipelineIds);
    const sourceIds = parseSourceIds(req.query.sourceIds);
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    const dateRange = getDateRange(period, dateFrom, dateTo);

    const bitrixLeadIdsFromSources = sourceIds
      ? await resolveBitrixLeadIdsForSources(companyId, sourceIds)
      : null;

    const slLeadWhere: Record<string, unknown> = { companyId };
    if (dateRange) slLeadWhere.leadCreatedAt = dateRange;
    if (pipelineIds) slLeadWhere.pipelineId = { in: pipelineIds };
    if (bitrixLeadIdsFromSources) {
      slLeadWhere.originalLeadId =
        bitrixLeadIdsFromSources.length > 0
          ? { in: bitrixLeadIdsFromSources }
          : { in: [-1] };
    }
    const leads = await prisma.salesLead.findMany({
      where: slLeadWhere,
      select: { pipelineId: true, pipelineName: true, isSale: true },
    });

    const saleWhere: Record<string, unknown> = { companyId, isSale: true };
    if (pipelineIds) saleWhere.pipelineId = { in: pipelineIds };
    if (bitrixLeadIdsFromSources) {
      saleWhere.originalLeadId =
        bitrixLeadIdsFromSources.length > 0
          ? { in: bitrixLeadIdsFromSources }
          : { in: [-1] };
    }
    if (dateRange) {
      saleWhere.OR = [
        { paymentDate: dateRange },
        { AND: [{ paymentDate: null }, { closedAt: dateRange }] },
      ];
    }
    const sales = await prisma.salesLead.findMany({
      where: saleWhere,
      select: { pipelineId: true, pipelineName: true, price: true, closedAt: true, paymentDate: true },
    });

    const rangeStart = dateRange?.gte || null;
    const rangeEnd = dateRange?.lte || new Date();
    const DAY_MS = 24 * 3600 * 1000;
    const dayKeys: string[] = [];
    if (rangeStart) {
      const startMs = rangeStart.getTime();
      const endMs = rangeEnd.getTime();
      const dayCount = Math.max(1, Math.ceil((endMs - startMs) / DAY_MS));
      for (let i = 0; i < dayCount; i += 1) {
        const dt = new Date(startMs + i * DAY_MS);
        dayKeys.push(dt.toISOString().slice(0, 10));
      }
    }

    type PipeAgg = {
      pipelineName: string;
      leadCount: number;
      qualifiedLeadCount: number;
      salesCount: number;
      revenue: number;
      sparkline: Map<string, number>;
    };
    const agg = new Map<number, PipeAgg>();
    const ensure = (pid: number, name: string): PipeAgg => {
      let v = agg.get(pid);
      if (!v) {
        v = {
          pipelineName: name,
          leadCount: 0,
          qualifiedLeadCount: 0,
          salesCount: 0,
          revenue: 0,
          sparkline: new Map(),
        };
        for (const k of dayKeys) v.sparkline.set(k, 0);
        agg.set(pid, v);
      }
      return v;
    };

    for (const l of leads) {
      if (l.pipelineId == null) continue;
      const cur = ensure(l.pipelineId, l.pipelineName || `Pipeline ${l.pipelineId}`);
      cur.leadCount += 1;
      if (l.isSale) cur.qualifiedLeadCount += 1;
    }

    for (const s of sales) {
      if (s.pipelineId == null) continue;
      const cur = ensure(s.pipelineId, s.pipelineName || `Pipeline ${s.pipelineId}`);
      cur.salesCount += 1;
      cur.revenue += s.price || 0;
      const dt = s.paymentDate || s.closedAt;
      if (dt) {
        const key = dt.toISOString().slice(0, 10);
        if (cur.sparkline.has(key)) {
          cur.sparkline.set(key, (cur.sparkline.get(key) || 0) + 1);
        }
      }
    }

    const totalRevenue = sales.reduce((acc, r) => acc + (r.price || 0), 0);
    let pipelines = [...agg.entries()]
      .map(([pid, a]) => {
        const conversion =
          a.leadCount > 0 ? (a.salesCount / a.leadCount) * 100 : 0;
        const revenueShare = totalRevenue > 0 ? (a.revenue / totalRevenue) * 100 : 0;
        const overallScore = Math.round(
          Math.min(100, conversion * 0.5 + revenueShare * 2.5)
        );
        return {
          pipelineId: pid,
          pipelineName: a.pipelineName,
          leadCount: a.leadCount,
          qualifiedLeadCount: a.leadCount,
          salesCount: a.salesCount,
          revenue: a.revenue,
          conversionRate: Math.round(conversion * 10) / 10,
          overallScore,
          sparkline: [...a.sparkline.entries()].map(([date, count]) => ({ date, count })),
          funnel: { lead: a.leadCount, qualified: a.leadCount, sale: a.salesCount },
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    if (search) {
      const q = search.toLowerCase();
      pipelines = pipelines.filter((p) =>
        p.pipelineName.toLowerCase().includes(q)
      );
    }

    success(res, {
      period: {
        key: period,
        from: dateRange?.gte?.toISOString() || null,
        to: dateRange?.lte?.toISOString() || null,
      },
      pipelines,
    });
  } catch (err) {
    console.error("Pipelines sales error:", err);
    error(res, "Voronkalar sotuv statistikasini olishda xatolik");
  }
};

// ── Bitrix task/zadacha statistikasi ────────────────────────────────
// Umumiy zadach  — COMPLETED=N bo'lgan barcha ochiq aktivliklar
// Prosrochenniy  — COMPLETED=N AND DEADLINE < hozir
// Bugungi        — COMPLETED=N AND DEADLINE bugungi Tashkent kun ichida
// Bez zadach     — ochiq deallar (STAGE_SEMANTIC_ID=P) orasida ochiq zadacha
//                  qo'yilmaganlari soni
export const getSalesTaskStats = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    // 60 soniyalik cache — Bitrix activity API sekin, real-time aniqlik shart emas
    const companyId = req.companyId!;
    const cacheKey = `task-stats:${companyId}:${req.query.managerIds || "*"}:${req.query.pipelineIds || "*"}`;
    const cached = cache.get<unknown>(cacheKey);
    if (cached) {
      success(res, cached);
      return;
    }

    const tNow = nowInTashkent();
    const y = tNow.getUTCFullYear();
    const m = tNow.getUTCMonth() + 1;
    const d = tNow.getUTCDate();

    const nowIso = new Date().toISOString();
    const todayStartIso = tashkentStartOfDay(y, m, d).toISOString();
    const todayEndIso = tashkentEndOfDay(y, m, d).toISOString();

    // Manager filter (bitrix_123 → 123)
    const managerIds = parseManagerIds(req.query.managerIds);
    const bitrixUserIds = managerIds
      ? managerIds
          .map((id) => {
            const m = id.match(/^bitrix_(\d+)$/);
            return m ? Number(m[1]) : null;
          })
          .filter((n): n is number => n !== null)
      : null;

    // Pipeline filter
    const pipelineIds = parsePipelineIds(req.query.pipelineIds);

    // ─── AmoCRM rejim — AmoCredential bor bo'lsa AmoCRM tasks API ishlatamiz
    const hasAmoCred = await prisma.amoCredential.findUnique({
      where: { companyId },
      select: { id: true },
    });
    if (hasAmoCred) {
      // Tasklar local AmoTask jadvalidan o'qiladi (webhook orqali to'ldiriladi).
      const baseWhere: Record<string, unknown> = { companyId, isCompleted: false };
      if (managerIds) baseWhere.responsibleManagerId = { in: managerIds };

      const now = new Date();
      const todayStart = tashkentStartOfDay(y, m, d);
      const todayEnd = tashkentEndOfDay(y, m, d);

      const [totalOpen, overdue, today] = await Promise.all([
        prisma.amoTask.count({ where: baseWhere }),
        prisma.amoTask.count({ where: { ...baseWhere, completeTill: { lt: now } } }),
        prisma.amoTask.count({
          where: { ...baseWhere, completeTill: { gte: todayStart, lte: todayEnd } },
        }),
      ]);

      // Bez zadach — ochiq deallar (jarayonda) - shu deallarda task'lar bog'langanlari
      const openDealsWhere: Record<string, unknown> = {
        companyId,
        isSale: false,
        closedAt: null,
      };
      if (pipelineIds) openDealsWhere.pipelineId = { in: pipelineIds };
      if (managerIds) openDealsWhere.responsibleManagerId = { in: managerIds };
      const openDeals = await prisma.salesLead.findMany({
        where: openDealsWhere,
        select: { leadId: true },
      });
      const openDealIds = openDeals.map((d) => d.leadId);

      const tasksOnLeads = await prisma.amoTask.findMany({
        where: {
          companyId,
          isCompleted: false,
          entityType: "leads",
          entityId: { in: openDealIds.length > 0 ? openDealIds : [-1] },
        },
        select: { entityId: true },
        distinct: ["entityId"],
      });
      const dealsWithTask = new Set(tasksOnLeads.map((t) => t.entityId));
      const dealsWithoutTask = openDealIds.filter((id) => !dealsWithTask.has(id)).length;

      const result = {
        totalOpen,
        overdue,
        today,
        dealsWithoutTask,
        openDeals: openDealIds.length,
      };
      cache.set(cacheKey, result, 60 * 1000);
      success(res, result);
      return;
    }

    // Base activity filter bilan manager filter qo'shamiz
    const withMgr = (f: Record<string, unknown>) => {
      const base = { ...f };
      if (bitrixUserIds && bitrixUserIds.length > 0) {
        base.RESPONSIBLE_ID = bitrixUserIds;
      }
      return base;
    };

    // 1) Umumiy ochiq zadach
    const totalResp = await bitrixCall("crm.activity.list", {
      filter: withMgr({ COMPLETED: "N" }),
      select: ["ID"],
      start: 0,
    });
    const totalOpen = totalResp.total || 0;

    // 2) Prosrochenniy
    const overdueResp = await bitrixCall("crm.activity.list", {
      filter: withMgr({ COMPLETED: "N", "<DEADLINE": nowIso }),
      select: ["ID"],
      start: 0,
    });
    const overdue = overdueResp.total || 0;

    // 3) Bugungi
    const todayResp = await bitrixCall("crm.activity.list", {
      filter: withMgr({
        COMPLETED: "N",
        ">=DEADLINE": todayStartIso,
        "<=DEADLINE": todayEndIso,
      }),
      select: ["ID"],
      start: 0,
    });
    const today = todayResp.total || 0;

    // 4) Bez zadach: ochiq deallar orasida ochiq aktivlik qo'yilmaganlari
    const dealsFilter: Record<string, unknown> = { STAGE_SEMANTIC_ID: "P" };
    if (pipelineIds && pipelineIds.length > 0) dealsFilter.CATEGORY_ID = pipelineIds;
    if (bitrixUserIds && bitrixUserIds.length > 0) dealsFilter.ASSIGNED_BY_ID = bitrixUserIds;
    const openDeals = await bitrixFetchAll<{ ID: string }>("crm.deal.list", {
      filter: dealsFilter,
      select: ["ID"],
    });
    const openDealIds = new Set(openDeals.map((x) => String(x.ID)));

    const activities = await bitrixFetchAll<{ OWNER_ID: string }>(
      "crm.activity.list",
      {
        filter: withMgr({ COMPLETED: "N", OWNER_TYPE_ID: 2 }),
        select: ["OWNER_ID"],
      }
    );
    const dealsWithTask = new Set(activities.map((a) => String(a.OWNER_ID)));

    let dealsWithoutTask = 0;
    for (const id of openDealIds) {
      if (!dealsWithTask.has(id)) dealsWithoutTask += 1;
    }

    const result = {
      totalOpen,
      overdue,
      today,
      dealsWithoutTask,
      openDeals: openDealIds.size,
    };
    cache.set(cacheKey, result, 60 * 1000); // 60 soniya
    success(res, result);
  } catch (err) {
    console.error("Sales task stats error:", err);
    error(res, "Zadach statistikasini olishda xatolik");
  }
};

// ── GET /api/sales/task-list?kind=total|overdue|today|noTask ─────────────
// Zadach KPI cardlardan ochiladigan ro'yxat. Manager filter va Aktiv bo'lim
// cheklovi qo'llanadi.
export const getSalesTaskList = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const companyId = req.companyId!;
    const kindRaw = String(req.query.kind || "total");
    const kind = (["total", "overdue", "today", "noTask"] as const).includes(
      kindRaw as "total" | "overdue" | "today" | "noTask",
    )
      ? (kindRaw as "total" | "overdue" | "today" | "noTask")
      : "total";

    // 60 soniyalik cache — Bitrix activity ro'yxati sekin chiqaradi
    const taskCacheKey = `task-list:${companyId}:${kind}:${req.query.managerIds || "*"}:${req.query.pipelineIds || "*"}`;
    const cachedList = cache.get<unknown>(taskCacheKey);
    if (cachedList) {
      success(res, cachedList);
      return;
    }

    const tNow = nowInTashkent();
    const y = tNow.getUTCFullYear();
    const m = tNow.getUTCMonth() + 1;
    const d = tNow.getUTCDate();
    const nowIso = new Date().toISOString();
    const todayStartIso = tashkentStartOfDay(y, m, d).toISOString();
    const todayEndIso = tashkentEndOfDay(y, m, d).toISOString();

    const managerIds = parseManagerIds(req.query.managerIds);
    const pipelineIds = parsePipelineIds(req.query.pipelineIds);

    // Aktiv bo'lim cheklovi
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { activeDepartmentIds: true },
    });
    const activeDeptIds = company?.activeDepartmentIds || [];
    let allowedManagerIds: string[] | null = null;
    if (activeDeptIds.length > 0) {
      const mgrs = await prisma.manager.findMany({
        where: { companyId, departmentId: { in: activeDeptIds } },
        select: { id: true },
      });
      allowedManagerIds = mgrs.map((m) => m.id);
      if (allowedManagerIds.length === 0) allowedManagerIds = ["__no_match__"];
    }

    const effectiveManagerIds = (() => {
      if (!allowedManagerIds) return managerIds;
      if (!managerIds) return allowedManagerIds;
      const allowed = new Set(allowedManagerIds);
      const intersect = managerIds.filter((id) => allowed.has(id));
      return intersect.length > 0 ? intersect : ["__no_match__"];
    })();

    // bitrix_NN → NN
    const bitrixUserIds = effectiveManagerIds
      ? effectiveManagerIds
          .map((id) => {
            const mt = id.match(/^bitrix_(\d+)$/);
            return mt ? Number(mt[1]) : null;
          })
          .filter((n): n is number => n !== null)
      : null;

    // ─── AmoCRM rejim ───
    const hasAmoCred = await prisma.amoCredential.findUnique({
      where: { companyId },
      select: { id: true },
    });
    if (hasAmoCred) {
      const localMgrsAmo = await prisma.manager.findMany({
        where: { companyId },
        select: { id: true, name: true, photoUrl: true },
      });
      const mgrById = new Map<string, { id: string; name: string; photoUrl: string | null }>();
      for (const mm of localMgrsAmo) mgrById.set(mm.id, mm);

      if (kind === "noTask") {
        const where: Record<string, unknown> = {
          companyId,
          isSale: false,
          closedAt: null,
        };
        if (pipelineIds) where.pipelineId = { in: pipelineIds };
        if (effectiveManagerIds) where.responsibleManagerId = { in: effectiveManagerIds };
        const openLeads = await prisma.salesLead.findMany({
          where,
          select: {
            leadId: true,
            statusName: true,
            leadCreatedAt: true,
            responsibleManagerId: true,
            contactPhone: true,
            contactName: true,
          },
          take: 1000,
          orderBy: { leadCreatedAt: "desc" },
        });

        // Tasks bog'langan deallar — bularni ro'yxatdan chiqaramiz
        const dealIdsAll = openLeads.map((l) => l.leadId);
        const tasksOnLeads = await prisma.amoTask.findMany({
          where: {
            companyId,
            isCompleted: false,
            entityType: "leads",
            entityId: { in: dealIdsAll.length > 0 ? dealIdsAll : [-1] },
          },
          select: { entityId: true },
          distinct: ["entityId"],
        });
        const dealsWithTask = new Set(tasksOnLeads.map((t) => t.entityId));
        const filteredLeads = openLeads.filter((l) => !dealsWithTask.has(l.leadId));

        // Telefon + ism — Audio + Client orqali
        const filteredIds = filteredLeads.map((l) => l.leadId);
        const ntPhoneByLead = new Map<number, string>();
        if (filteredIds.length > 0) {
          const audios = await prisma.audioFile.findMany({
            where: { companyId, leadId: { in: filteredIds }, phoneNumber: { not: null } },
            select: { leadId: true, phoneNumber: true },
          });
          for (const a of audios) {
            if (a.leadId == null || !a.phoneNumber) continue;
            if (!ntPhoneByLead.has(a.leadId)) ntPhoneByLead.set(a.leadId, a.phoneNumber);
          }
        }
        const ntAllPhones = new Set<string>([...ntPhoneByLead.values()]);
        for (const l of filteredLeads) if (l.contactPhone) ntAllPhones.add(l.contactPhone);
        const ntNameByPhone = new Map<string, string>();
        if (ntAllPhones.size > 0) {
          const clients = await prisma.client.findMany({
            where: { companyId, phoneNumber: { in: [...ntAllPhones] }, name: { not: null } },
            select: { phoneNumber: true, name: true },
          });
          for (const c of clients) if (c.name) ntNameByPhone.set(c.phoneNumber, c.name);
        }

        const items = filteredLeads.map((l) => {
          const mgr = l.responsibleManagerId ? mgrById.get(l.responsibleManagerId) : null;
          const phone = l.contactPhone || ntPhoneByLead.get(l.leadId) || null;
          const clientName =
            l.contactName || (phone ? ntNameByPhone.get(phone) || null : null);
          return {
            id: String(l.leadId),
            title: l.statusName || `Lead #${l.leadId}`,
            clientName,
            phoneNumber: phone,
            statusName: l.statusName,
            date: l.leadCreatedAt.toISOString(),
            manager: mgr?.name || null,
            managerPhotoUrl: mgr?.photoUrl || null,
            type: "deal" as const,
          };
        });
        const noTaskResult = { kind, count: items.length, items };
        cache.set(taskCacheKey, noTaskResult, 60 * 1000);
        success(res, noTaskResult);
        return;
      }

      // total / overdue / today — local AmoTask jadvali
      const taskWhere: Record<string, unknown> = { companyId, isCompleted: false };
      if (effectiveManagerIds) taskWhere.responsibleManagerId = { in: effectiveManagerIds };
      const now = new Date();
      if (kind === "overdue") taskWhere.completeTill = { lt: now };
      if (kind === "today") {
        taskWhere.completeTill = {
          gte: tashkentStartOfDay(y, m, d),
          lte: tashkentEndOfDay(y, m, d),
        };
      }

      const tasks = await prisma.amoTask.findMany({
        where: taskWhere,
        orderBy: kind === "today"
          ? { completeTill: "asc" }
          : { createdAt: "desc" },
        take: 1000,
        select: {
          taskId: true,
          text: true,
          completeTill: true,
          createdAt: true,
          responsibleManagerId: true,
          entityId: true,
          entityType: true,
        },
      });

      // Telefon + mijoz ismi — task entityType=leads bo'lsa, SalesLead.contactPhone + AudioFile/Client orqali
      const taskLeadIds = tasks
        .filter((t) => t.entityType === "leads" && t.entityId != null)
        .map((t) => t.entityId as number);
      const taskPhoneByLead = new Map<number, string>();
      const taskNameByLead = new Map<number, string>();
      if (taskLeadIds.length > 0) {
        const sLeads = await prisma.salesLead.findMany({
          where: { companyId, leadId: { in: taskLeadIds } },
          select: { leadId: true, contactPhone: true, contactName: true },
        });
        for (const sl of sLeads) {
          if (sl.contactPhone) taskPhoneByLead.set(sl.leadId, sl.contactPhone);
          if (sl.contactName) taskNameByLead.set(sl.leadId, sl.contactName);
        }
        const audios = await prisma.audioFile.findMany({
          where: { companyId, leadId: { in: taskLeadIds }, phoneNumber: { not: null } },
          select: { leadId: true, phoneNumber: true },
        });
        for (const a of audios) {
          if (a.leadId == null || !a.phoneNumber) continue;
          if (!taskPhoneByLead.has(a.leadId)) taskPhoneByLead.set(a.leadId, a.phoneNumber);
        }
      }
      const taskPhones = [...new Set([...taskPhoneByLead.values()])];
      const taskNameByPhone = new Map<string, string>();
      if (taskPhones.length > 0) {
        const clients = await prisma.client.findMany({
          where: { companyId, phoneNumber: { in: taskPhones }, name: { not: null } },
          select: { phoneNumber: true, name: true },
        });
        for (const c of clients) if (c.name) taskNameByPhone.set(c.phoneNumber, c.name);
      }

      const items = tasks.map((t) => {
        const mgr = t.responsibleManagerId ? mgrById.get(t.responsibleManagerId) : null;
        const phone =
          t.entityId != null && t.entityType === "leads"
            ? taskPhoneByLead.get(t.entityId) || null
            : null;
        const directName =
          t.entityId != null && t.entityType === "leads"
            ? taskNameByLead.get(t.entityId) || null
            : null;
        const clientName =
          directName || (phone ? taskNameByPhone.get(phone) || null : null);
        return {
          id: String(t.taskId),
          title: t.text || `Task #${t.taskId}`,
          clientName,
          phoneNumber: phone,
          statusName: t.completeTill
            ? t.completeTill.toLocaleDateString("uz-UZ")
            : null,
          date: (t.completeTill || t.createdAt).toISOString(),
          manager: mgr?.name || null,
          managerPhotoUrl: mgr?.photoUrl || null,
          type: "activity" as const,
          ownerId: t.entityId ? String(t.entityId) : null,
        };
      });
      const taskResult = { kind, count: items.length, items };
      cache.set(taskCacheKey, taskResult, 60 * 1000);
      success(res, taskResult);
      return;
    }

    const withMgr = (f: Record<string, unknown>) => {
      const base = { ...f };
      if (bitrixUserIds && bitrixUserIds.length > 0) {
        base.RESPONSIBLE_ID = bitrixUserIds;
      }
      return base;
    };

    // Manager nomi — Bitrix user ID dan
    const localMgrs = await prisma.manager.findMany({
      where: { companyId },
      select: { id: true, name: true, photoUrl: true },
    });
    const mgrByBitrixId = new Map<string, { id: string; name: string; photoUrl: string | null }>();
    for (const m of localMgrs) {
      const mt = m.id.match(/^bitrix_(\d+)$/);
      if (mt) mgrByBitrixId.set(mt[1], m);
    }

    if (kind === "noTask") {
      // Open dealdan task'siz bo'lganlar
      const dealsFilter: Record<string, unknown> = { STAGE_SEMANTIC_ID: "P" };
      if (pipelineIds && pipelineIds.length > 0)
        dealsFilter.CATEGORY_ID = pipelineIds;
      if (bitrixUserIds && bitrixUserIds.length > 0)
        dealsFilter.ASSIGNED_BY_ID = bitrixUserIds;

      const openDeals = await bitrixFetchAll<{
        ID: string;
        TITLE: string;
        ASSIGNED_BY_ID: string;
        STAGE_NAME: string;
        DATE_CREATE: string;
      }>("crm.deal.list", {
        filter: dealsFilter,
        select: ["ID", "TITLE", "ASSIGNED_BY_ID", "STAGE_NAME", "DATE_CREATE"],
      });

      const activities = await bitrixFetchAll<{ OWNER_ID: string }>(
        "crm.activity.list",
        {
          filter: withMgr({ COMPLETED: "N", OWNER_TYPE_ID: 2 }),
          select: ["OWNER_ID"],
        },
      );
      const dealsWithTask = new Set(activities.map((a) => String(a.OWNER_ID)));

      const items = openDeals
        .filter((dd) => !dealsWithTask.has(String(dd.ID)))
        .slice(0, 1000)
        .map((dd) => {
          const mgr = mgrByBitrixId.get(String(dd.ASSIGNED_BY_ID));
          return {
            id: String(dd.ID),
            title: dd.TITLE || `Deal #${dd.ID}`,
            statusName: dd.STAGE_NAME,
            date: dd.DATE_CREATE,
            manager: mgr?.name || null,
            managerPhotoUrl: mgr?.photoUrl || null,
            type: "deal",
          };
        });

      const noTaskResult = { kind, count: items.length, items };
      cache.set(taskCacheKey, noTaskResult, 60 * 1000);
      success(res, noTaskResult);
      return;
    }

    // total / overdue / today — crm.activity.list
    const baseFilter: Record<string, unknown> = withMgr({ COMPLETED: "N" });
    if (kind === "overdue") baseFilter["<DEADLINE"] = nowIso;
    if (kind === "today") {
      baseFilter[">=DEADLINE"] = todayStartIso;
      baseFilter["<=DEADLINE"] = todayEndIso;
    }

    const acts = await bitrixFetchAll<{
      ID: string;
      SUBJECT: string;
      DEADLINE: string | null;
      RESPONSIBLE_ID: string;
      OWNER_ID: string;
      OWNER_TYPE_ID: string;
      DESCRIPTION: string;
      TYPE_ID: string;
      CREATED: string;
    }>("crm.activity.list", {
      filter: baseFilter,
      select: [
        "ID",
        "SUBJECT",
        "DEADLINE",
        "RESPONSIBLE_ID",
        "OWNER_ID",
        "OWNER_TYPE_ID",
        "TYPE_ID",
        "CREATED",
      ],
      order: kind === "today" ? { DEADLINE: "ASC" } : { CREATED: "DESC" },
    });

    const items = acts.slice(0, 1000).map((a) => {
      const mgr = mgrByBitrixId.get(String(a.RESPONSIBLE_ID));
      return {
        id: String(a.ID),
        title: a.SUBJECT || `Aktivlik #${a.ID}`,
        statusName: a.DEADLINE
          ? new Date(a.DEADLINE).toLocaleDateString("uz-UZ")
          : null,
        date: a.DEADLINE || a.CREATED,
        manager: mgr?.name || null,
        managerPhotoUrl: mgr?.photoUrl || null,
        type: "activity",
        ownerId: a.OWNER_ID ? String(a.OWNER_ID) : null,
      };
    });

    const taskResult = { kind, count: items.length, items };
    cache.set(taskCacheKey, taskResult, 60 * 1000);
    success(res, taskResult);
  } catch (err) {
    console.error("Sales task list error:", err);
    error(res, "Zadach ro'yxatini olishda xatolik");
  }
};

// ── GET /api/sales/kelishilgan-tolov — "Kelishilgan to'lov" KPI ─────────
// Bitrix custom field UF_CRM_1761119000060 — "Kelishilgan to'lov sanasi".
// Davr ichida shu sana tushadigan dealar (hamma statuslar) — frontend
// KpiCard + modalda ko'rsatadi.
// KPI cardlardan ochiladigan lid ro'yxati endpoint.
// kind: "lid" — barcha Bitrix leadlar (Lead jadvali)
//       "qualified" — Lead.isConverted = true (sifatli lid)
//       "sotuv"  — SalesLead.isSale = true
export const getKpiLeadsList = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const companyId = req.companyId!;
    const kindRaw = String(req.query.kind || "lid");
    const kind = (["lid", "qualified", "sotuv"] as const).includes(
      kindRaw as "lid" | "qualified" | "sotuv",
    )
      ? (kindRaw as "lid" | "qualified" | "sotuv")
      : "lid";

    const period = (req.query.period as string) || "month";
    const dateFrom = req.query.dateFrom as string | undefined;
    const dateTo = req.query.dateTo as string | undefined;
    const pipelineIds = parsePipelineIds(req.query.pipelineIds);
    const managerIds = parseManagerIds(req.query.managerIds);
    const sourceIds = parseSourceIds(req.query.sourceIds);

    const dateRange = getDateRange(period, dateFrom, dateTo);

    // Aktiv bo'limlar — boshliq tanlagan bo'lsa shu bo'lim menejerlarini olamiz
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { activeDepartmentIds: true },
    });
    const activeDeptIds = company?.activeDepartmentIds || [];
    let activeDeptManagerIds: string[] | null = null;
    if (activeDeptIds.length > 0) {
      const mgrs = await prisma.manager.findMany({
        where: { companyId, departmentId: { in: activeDeptIds } },
        select: { id: true },
      });
      activeDeptManagerIds = mgrs.map((m) => m.id);
      if (activeDeptManagerIds.length === 0) activeDeptManagerIds = ["__no_match__"];
    }

    // Joriy filter managerId va aktiv bo'lim cheklovini birlashtiramiz
    const effectiveManagerIds = (() => {
      if (!activeDeptManagerIds) return managerIds; // aktiv bo'lim sozlanmagan
      if (!managerIds) return activeDeptManagerIds; // faqat aktiv bo'lim
      const allowed = new Set(activeDeptManagerIds);
      const intersect = managerIds.filter((id) => allowed.has(id));
      return intersect.length > 0 ? intersect : ["__no_match__"];
    })();

    const leadBitrixIdsFromPipelines = pipelineIds
      ? await resolveLeadIdsForPipelines(companyId, pipelineIds)
      : null;
    const bitrixLeadIdsFromSources = sourceIds
      ? await resolveBitrixLeadIdsForSources(companyId, sourceIds)
      : null;

    const sourceMap = await getSourceMap();

    if (kind === "sotuv") {
      // SalesLead.isSale=true bo'lganlar.
      // Davr filtri overview/computeByManagerMap bilan bir xil:
      //   AmoCRM (paymentDate bor) → paymentDate bo'yicha
      //   Bitrix yoki paymentDate=null → closedAt bo'yicha
      // Bu mantiqsiz bo'lsa, overview va lid ro'yxati turli sonlarni ko'rsatadi.
      const where: Record<string, unknown> = { companyId, isSale: true };
      if (dateRange) {
        where.OR = [
          { paymentDate: dateRange },
          { AND: [{ paymentDate: null }, { closedAt: dateRange }] },
        ];
      }
      if (pipelineIds) where.pipelineId = { in: pipelineIds };
      if (effectiveManagerIds) where.responsibleManagerId = { in: effectiveManagerIds };
      if (bitrixLeadIdsFromSources) {
        where.originalLeadId = { in: bitrixLeadIdsFromSources };
      }

      const deals = await prisma.salesLead.findMany({
        where,
        select: {
          leadId: true,
          statusName: true,
          pipelineName: true,
          price: true,
          closedAt: true,
          leadCreatedAt: true,
          originalLeadId: true,
          contactPhone: true,
          contactName: true,
          manager: { select: { id: true, name: true, photoUrl: true } },
        },
        orderBy: { closedAt: "desc" },
        take: 1000,
      });

      // Source nomi — originalLeadId orqali Lead jadvalidan
      const originalIds = deals
        .map((d) => d.originalLeadId)
        .filter((v): v is number => v != null);
      const leadSourceMap = new Map<number, string | null>();
      if (originalIds.length > 0) {
        const leads = await prisma.lead.findMany({
          where: { companyId, bitrixLeadId: { in: originalIds } },
          select: { bitrixLeadId: true, sourceId: true },
        });
        for (const l of leads) {
          leadSourceMap.set(l.bitrixLeadId, l.sourceId);
        }
      }

      // Telefon va mijoz ismi — AudioFile + Client jadvallari orqali
      const dealPhoneByLead = new Map<number, string>();
      const dealLeadIds = deals.map((d) => d.leadId).filter((v): v is number => v != null);
      if (dealLeadIds.length > 0) {
        const audios = await prisma.audioFile.findMany({
          where: { companyId, leadId: { in: dealLeadIds }, phoneNumber: { not: null } },
          select: { leadId: true, phoneNumber: true },
        });
        for (const a of audios) {
          if (a.leadId == null || !a.phoneNumber) continue;
          if (!dealPhoneByLead.has(a.leadId)) dealPhoneByLead.set(a.leadId, a.phoneNumber);
        }
      }
      const dealAllPhones = new Set<string>([...dealPhoneByLead.values()]);
      for (const d of deals) if (d.contactPhone) dealAllPhones.add(d.contactPhone);
      const dealNameByPhone = new Map<string, string>();
      if (dealAllPhones.size > 0) {
        const clients = await prisma.client.findMany({
          where: { companyId, phoneNumber: { in: [...dealAllPhones] }, name: { not: null } },
          select: { phoneNumber: true, name: true },
        });
        for (const c of clients) if (c.name) dealNameByPhone.set(c.phoneNumber, c.name);
      }

      const totalAmount = deals.reduce((s, d) => s + cleanPrice(d.price), 0);
      success(res, {
        kind,
        count: deals.length,
        totalAmount,
        items: deals.map((d) => {
          const srcId = d.originalLeadId
            ? leadSourceMap.get(d.originalLeadId) || null
            : null;
          const phone =
            d.contactPhone || (d.leadId ? dealPhoneByLead.get(d.leadId) || null : null);
          const clientName =
            d.contactName || (phone ? dealNameByPhone.get(phone) || null : null);
          return {
            id: String(d.leadId ?? ""),
            title: d.statusName || `Deal #${d.leadId}`,
            clientName,
            phoneNumber: phone,
            pipelineName: d.pipelineName,
            price: d.price,
            date: d.closedAt || d.leadCreatedAt,
            sourceName: srcId ? sourceMap.get(srcId) || srcId : null,
            manager: d.manager?.name || null,
            managerPhotoUrl: d.manager?.photoUrl || null,
          };
        }),
      });
      return;
    }

    // "lid" yoki "qualified" — AmoCRM rejimida SalesLead, Bitrix rejimida Lead jadvalidan
    const hasAmoCredKpi = await prisma.amoCredential.findUnique({
      where: { companyId },
      select: { id: true },
    });

    if (hasAmoCredKpi) {
      const where: Record<string, unknown> = { companyId };
      if (dateRange) where.leadCreatedAt = dateRange;
      if (pipelineIds) where.pipelineId = { in: pipelineIds };
      if (effectiveManagerIds) where.responsibleManagerId = { in: effectiveManagerIds };
      // "qualified" — Vision (AmoCRM)'da yopilgan dealar (closedAt not null)
      if (kind === "qualified") where.closedAt = { not: null };

      const slLeads = await prisma.salesLead.findMany({
        where,
        select: {
          leadId: true,
          statusName: true,
          pipelineName: true,
          price: true,
          leadCreatedAt: true,
          closedAt: true,
          isSale: true,
          leadTags: true,
          contactPhone: true,
          contactName: true,
          manager: { select: { id: true, name: true, photoUrl: true } },
        },
        orderBy: { leadCreatedAt: "desc" },
        take: 1000,
      });

      // Telefon raqamini AudioFile.leadId orqali olamiz (SalesLead.contactPhone bo'lmagan lidlar uchun)
      const phoneByLead = new Map<number, string>();
      const leadIds = slLeads.map((l) => l.leadId);
      if (leadIds.length > 0) {
        const audios = await prisma.audioFile.findMany({
          where: { companyId, leadId: { in: leadIds }, phoneNumber: { not: null } },
          select: { leadId: true, phoneNumber: true },
        });
        for (const a of audios) {
          if (a.leadId == null || !a.phoneNumber) continue;
          if (!phoneByLead.has(a.leadId)) phoneByLead.set(a.leadId, a.phoneNumber);
        }
      }

      // Mijoz ismini phoneNumber orqali Client jadvalidan olamiz
      const allPhones = new Set<string>([...phoneByLead.values()]);
      for (const l of slLeads) if (l.contactPhone) allPhones.add(l.contactPhone);
      const nameByPhone = new Map<string, string>();
      if (allPhones.size > 0) {
        const clients = await prisma.client.findMany({
          where: { companyId, phoneNumber: { in: [...allPhones] }, name: { not: null } },
          select: { phoneNumber: true, name: true },
        });
        for (const c of clients) if (c.name) nameByPhone.set(c.phoneNumber, c.name);
      }

      success(res, {
        kind,
        count: slLeads.length,
        items: slLeads.map((l) => {
          const phone = l.contactPhone || phoneByLead.get(l.leadId) || null;
          const clientName =
            l.contactName || (phone ? nameByPhone.get(phone) || null : null);
          return {
            id: String(l.leadId),
            title: l.statusName || `Lid #${l.leadId}`,
            clientName,
            statusName: l.statusName,
            phoneNumber: phone,
            opportunity: l.price || 0,
            date: l.leadCreatedAt,
            sourceName: l.leadTags || null,
            pipelineName: l.pipelineName,
            manager: l.manager?.name || null,
            managerPhotoUrl: l.manager?.photoUrl || null,
            isConverted: l.closedAt != null,
          };
        }),
      });
      return;
    }

    // Bitrix rejim
    const where: Record<string, unknown> = { companyId };
    if (dateRange) where.dateCreate = dateRange;
    if (effectiveManagerIds) where.responsibleManagerId = { in: effectiveManagerIds };
    if (kind === "qualified") where.isConverted = true;

    // Source filter — to'g'ridan-to'g'ri Lead.sourceId
    if (sourceIds) where.sourceId = { in: sourceIds };

    // Pipeline filter — leadlarni ma'lum pipeline'dagi dealga aylangan deb cheklaymiz
    if (leadBitrixIdsFromPipelines) {
      where.bitrixLeadId = { in: leadBitrixIdsFromPipelines };
    }

    const leads = await prisma.lead.findMany({
      where,
      select: {
        id: true,
        bitrixLeadId: true,
        title: true,
        statusName: true,
        sourceId: true,
        opportunity: true,
        dateCreate: true,
        isConverted: true,
        manager: { select: { id: true, name: true, photoUrl: true } },
      },
      orderBy: { dateCreate: "desc" },
      take: 1000,
    });

    success(res, {
      kind,
      count: leads.length,
      items: leads.map((l) => ({
        id: String(l.bitrixLeadId),
        title: l.title || `Lid #${l.bitrixLeadId}`,
        statusName: l.statusName,
        opportunity: l.opportunity || 0,
        date: l.dateCreate,
        sourceName: l.sourceId ? sourceMap.get(l.sourceId) || l.sourceId : null,
        manager: l.manager?.name || null,
        managerPhotoUrl: l.manager?.photoUrl || null,
        isConverted: l.isConverted,
      })),
    });
  } catch (err) {
    console.error("getKpiLeadsList error:", err);
    error(res, "Lid ro'yxatini olishda xatolik");
  }
};

export const getKelishilganTolov = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const companyId = req.companyId!;
    const period = (req.query.period as string) || "month";
    const dateFrom = req.query.dateFrom as string | undefined;
    const dateTo = req.query.dateTo as string | undefined;
    const pipelineIds = parsePipelineIds(req.query.pipelineIds);
    const managerIds = parseManagerIds(req.query.managerIds);
    const sourceIds = parseSourceIds(req.query.sourceIds);

    const dateRange = getDateRange(period, dateFrom, dateTo);

    const bitrixLeadIdsFromSources = sourceIds
      ? await resolveBitrixLeadIdsForSources(companyId, sourceIds)
      : null;

    const where: Record<string, unknown> = {
      companyId,
      paymentDate: { not: null },
    };
    if (dateRange) where.paymentDate = dateRange;
    if (pipelineIds) where.pipelineId = { in: pipelineIds };
    if (managerIds) where.responsibleManagerId = { in: managerIds };
    if (bitrixLeadIdsFromSources) {
      where.originalLeadId = { in: bitrixLeadIdsFromSources };
    }

    const deals = await prisma.salesLead.findMany({
      where,
      select: {
        leadId: true,
        statusName: true,
        price: true,
        paymentDate: true,
        pipelineName: true,
        responsibleManagerId: true,
        manager: { select: { id: true, name: true, photoUrl: true } },
      },
      orderBy: { paymentDate: "asc" },
      take: 500,
    });

    const amount = deals.reduce((sum, d) => sum + cleanPrice(d.price), 0);

    success(res, {
      count: deals.length,
      amount,
      period: {
        key: period,
        from: dateRange?.gte?.toISOString() || null,
        to: dateRange?.lte?.toISOString() || null,
      },
      deals: deals.map((d) => ({
        id: String(d.leadId ?? ""),
        title: d.statusName || `Deal #${d.leadId}`,
        paymentDate: d.paymentDate,
        price: d.price,
        pipelineName: d.pipelineName,
        manager: d.manager?.name || null,
      })),
    });
  } catch (err) {
    console.error("Kelishilgan tolov error:", err);
    error(res, "Kelishilgan to'lov ma'lumotlarini olishda xatolik");
  }
};

// ── Kunlik to'liq to'lov soni + asl summa (EDIT-012) ──────────────────
// Kunlik (masalan 2026-04-27 uchun) shu kun:
//   - To'liq to'lov soni (isSale=true AND isPartialPayment=false)
//   - Qisman to'lov soni (isPartialPayment=true)
//   - Bugun tushgan summa = SUM(price)
//   - Asl to'liq summa (kelishilgan to'liq summa). Hozir SalesLead'da
//     "asl to'liq narx" field yo'q — fallback sifatida price ishlatiladi.
//     (Eslatma: real "asl narx" uchun yangi field kerak — schema o'zgarishi.)
//   - Davriy o'rtacha (oxirgi 30 kun ichidagi kunlik o'rtachalar)
//
// Query params:
//   - date: YYYY-MM-DD (Tashkent local kun). Bo'sh bo'lsa — bugun.
//   - managerId: ixtiyoriy — bitta menejer uchun filter
//   - managerIds: ixtiyoriy comma-separated — bir nechta menejer
//   - pipelineIds: ixtiyoriy
//   - sourceIds: ixtiyoriy
export const getDailySummary = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const companyId = req.companyId!;

    // Sana parsing — agar bo'sh bo'lsa bugun (Tashkent)
    const rawDate = (req.query.date as string | undefined)?.trim();
    let y: number, m: number, d: number;
    if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      const [yy, mm, dd] = rawDate.split("-").map(Number);
      y = yy; m = mm; d = dd;
    } else {
      const tNow = nowInTashkent();
      y = tNow.getUTCFullYear();
      m = tNow.getUTCMonth() + 1;
      d = tNow.getUTCDate();
    }
    const dayStart = tashkentStartOfDay(y, m, d);
    const dayEnd = tashkentEndOfDay(y, m, d);

    // Yagona managerId (frontend convenience) yoki ko'p managerIds
    const singleMgr = (req.query.managerId as string | undefined)?.trim();
    const managerIds = singleMgr
      ? [singleMgr]
      : parseManagerIds(req.query.managerIds);
    const pipelineIds = parsePipelineIds(req.query.pipelineIds);
    const sourceIds = parseSourceIds(req.query.sourceIds);
    const bitrixLeadIdsFromSources = sourceIds
      ? await resolveBitrixLeadIdsForSources(companyId, sourceIds)
      : null;

    // ─── 1) Shu kun: paymentDate = dayRange bo'lgan barcha sotuvlar ───
    const dayWhere: Record<string, unknown> = {
      companyId,
      isSale: true,
      paymentDate: { gte: dayStart, lte: dayEnd },
    };
    if (managerIds) dayWhere.responsibleManagerId = { in: managerIds };
    if (pipelineIds) dayWhere.pipelineId = { in: pipelineIds };
    if (bitrixLeadIdsFromSources) {
      dayWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
    }

    const dayDeals = await prisma.salesLead.findMany({
      where: dayWhere,
      select: {
        leadId: true,
        price: true,
        isPartialPayment: true,
        paymentDate: true,
        statusName: true,
        pipelineName: true,
        responsibleManagerId: true,
        manager: { select: { id: true, name: true, photoUrl: true } },
      },
      orderBy: { paymentDate: "asc" },
    });

    // To'liq to'lov / qisman to'lov ajratish
    let fullPaymentCount = 0;
    let partialPaymentCount = 0;
    let receivedAmount = 0;          // shu kunda tushgan real summa
    let originalFullAmount = 0;       // asl to'liq summa (fallback: price)
    for (const dl of dayDeals) {
      const cleaned = cleanPrice(dl.price);
      receivedAmount += cleaned;
      // Asl to'liq summa — hozir alohida field yo'q, fallback price.
      // TODO: schema'ga `originalFullPrice` field qo'shilsa shu yerda ishlatiladi.
      originalFullAmount += cleaned;
      if (dl.isPartialPayment) {
        partialPaymentCount += 1;
      } else {
        fullPaymentCount += 1;
      }
    }
    const totalSalesCount = fullPaymentCount + partialPaymentCount;

    // ─── 2) Oxirgi 30 kun davriy o'rtacha (shu kun chiqarib tashlangan) ───
    // Foydalanuvchi 27-aprel ko'rsa, undan oldingi 30 kunning kunlik o'rtachasi
    const periodStart = new Date(dayStart.getTime() - 30 * 24 * 3600 * 1000);
    const periodEnd = new Date(dayStart.getTime() - 1); // tanlangan kunni chiqarib tashlash

    const periodWhere: Record<string, unknown> = {
      companyId,
      isSale: true,
      paymentDate: { gte: periodStart, lte: periodEnd },
    };
    if (managerIds) periodWhere.responsibleManagerId = { in: managerIds };
    if (pipelineIds) periodWhere.pipelineId = { in: pipelineIds };
    if (bitrixLeadIdsFromSources) {
      periodWhere.originalLeadId = { in: bitrixLeadIdsFromSources };
    }

    const periodDeals = await prisma.salesLead.findMany({
      where: periodWhere,
      select: {
        price: true,
        isPartialPayment: true,
        paymentDate: true,
      },
    });

    // Kunlik bo'yicha agregat
    const dailyMap = new Map<string, {
      fullCount: number;
      partialCount: number;
      received: number;
      originalFull: number;
    }>();
    for (const dl of periodDeals) {
      if (!dl.paymentDate) continue;
      // Tashkent kun (YYYY-MM-DD)
      const tashkentDate = new Date(dl.paymentDate.getTime() + TASHKENT_OFFSET_HOURS * 3600 * 1000);
      const key = tashkentDate.toISOString().slice(0, 10);
      const cur = dailyMap.get(key) || {
        fullCount: 0,
        partialCount: 0,
        received: 0,
        originalFull: 0,
      };
      const cleaned = cleanPrice(dl.price);
      cur.received += cleaned;
      cur.originalFull += cleaned;
      if (dl.isPartialPayment) cur.partialCount += 1;
      else cur.fullCount += 1;
      dailyMap.set(key, cur);
    }

    const daysWithData = dailyMap.size;
    let periodFullCount = 0;
    let periodPartialCount = 0;
    let periodReceived = 0;
    let periodOriginalFull = 0;
    for (const v of dailyMap.values()) {
      periodFullCount += v.fullCount;
      periodPartialCount += v.partialCount;
      periodReceived += v.received;
      periodOriginalFull += v.originalFull;
    }

    // Kalendar kunlar soni (30 kun yoki kichikroq) — o'rtachalarni shu bo'yicha
    const calendarDays = 30;
    const avg = (val: number): number =>
      calendarDays > 0 ? Math.round(val / calendarDays) : 0;

    success(res, {
      date: `${y.toString().padStart(4, "0")}-${m.toString().padStart(2, "0")}-${d.toString().padStart(2, "0")}`,
      // Shu kun
      day: {
        fullPaymentCount,
        partialPaymentCount,
        totalSalesCount,
        receivedAmount,
        originalFullAmount,
        deals: dayDeals.map((dl) => ({
          id: String(dl.leadId),
          title: dl.statusName || `Deal #${dl.leadId}`,
          price: cleanPrice(dl.price),
          isPartialPayment: dl.isPartialPayment,
          paymentDate: dl.paymentDate,
          pipelineName: dl.pipelineName,
          manager: dl.manager?.name || null,
          managerPhotoUrl: dl.manager?.photoUrl || null,
        })),
      },
      // Oxirgi 30 kun (shu kun chiqarib tashlangan)
      period: {
        from: periodStart.toISOString(),
        to: periodEnd.toISOString(),
        calendarDays,
        daysWithData,
        totalFullCount: periodFullCount,
        totalPartialCount: periodPartialCount,
        totalReceivedAmount: periodReceived,
        totalOriginalFullAmount: periodOriginalFull,
      },
      // Kunlik o'rtacha (oxirgi 30 kunga)
      avgPerDay: {
        fullPaymentCount: calendarDays > 0
          ? Math.round((periodFullCount / calendarDays) * 10) / 10
          : 0,
        partialPaymentCount: calendarDays > 0
          ? Math.round((periodPartialCount / calendarDays) * 10) / 10
          : 0,
        totalSalesCount: calendarDays > 0
          ? Math.round(((periodFullCount + periodPartialCount) / calendarDays) * 10) / 10
          : 0,
        receivedAmount: avg(periodReceived),
        originalFullAmount: avg(periodOriginalFull),
      },
      // DIQQAT: `originalFullAmount` hozir `price` bilan teng — schema'ga
      // alohida "originalFullPrice" field qo'shilmagan. Real asl narxni
      // ko'rsatish uchun SalesLead.originalFullPrice yoki AmoCRM custom
      // field id ulanishi kerak.
      meta: {
        originalPriceSource: "fallback_price",
        note: "originalFullAmount = SUM(price). To'liq narx field qo'shilmagan.",
      },
    });
  } catch (err) {
    console.error("Daily summary error:", err);
    error(res, "Kunlik xulosa ma'lumotlarini olishda xatolik");
  }
};
