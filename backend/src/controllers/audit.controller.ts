import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";

// Tashkent TZ (UTC+5) — dashboard/sales bilan bir xil
const TZ = 5;
const tashkentStartOfDay = (y: number, m: number, d: number): Date =>
  new Date(Date.UTC(y, m - 1, d, -TZ, 0, 0));
const tashkentEndOfDay = (y: number, m: number, d: number): Date =>
  new Date(Date.UTC(y, m - 1, d, 23 - TZ, 59, 59, 999));
const nowInTashkent = (): Date =>
  new Date(Date.now() + TZ * 3600 * 1000);

const getDateRange = (
  period: string,
  dateFrom?: string,
  dateTo?: string
): { gte?: Date; lte?: Date } | null => {
  const tNow = nowInTashkent();
  const y = tNow.getUTCFullYear();
  const m = tNow.getUTCMonth() + 1;
  const d = tNow.getUTCDate();

  switch (period) {
    case "today":
      return {
        gte: tashkentStartOfDay(y, m, d),
        lte: tashkentEndOfDay(y, m, d),
      };
    case "yesterday": {
      const yest = new Date(Date.UTC(y, m - 1, d - 1));
      return {
        gte: tashkentStartOfDay(
          yest.getUTCFullYear(),
          yest.getUTCMonth() + 1,
          yest.getUTCDate()
        ),
        lte: tashkentEndOfDay(
          yest.getUTCFullYear(),
          yest.getUTCMonth() + 1,
          yest.getUTCDate()
        ),
      };
    }
    case "week": {
      const day = tNow.getUTCDay();
      const diff = day === 0 ? 6 : day - 1;
      const mon = new Date(Date.UTC(y, m - 1, d - diff));
      return {
        gte: tashkentStartOfDay(
          mon.getUTCFullYear(),
          mon.getUTCMonth() + 1,
          mon.getUTCDate()
        ),
        lte: tashkentEndOfDay(y, m, d),
      };
    }
    case "month":
      return {
        gte: tashkentStartOfDay(y, m, 1),
        lte: tashkentEndOfDay(y, m, d),
      };
    case "last3months": {
      const start = new Date(Date.UTC(y, m - 1 - 3, d));
      return {
        gte: tashkentStartOfDay(
          start.getUTCFullYear(),
          start.getUTCMonth() + 1,
          start.getUTCDate()
        ),
        lte: tashkentEndOfDay(y, m, d),
      };
    }
    case "custom": {
      const r: { gte?: Date; lte?: Date } = {};
      if (dateFrom) {
        const [yy, mm, dd] = dateFrom.split("-").map(Number);
        if (yy && mm && dd) r.gte = tashkentStartOfDay(yy, mm, dd);
      }
      if (dateTo) {
        const [yy, mm, dd] = dateTo.split("-").map(Number);
        if (yy && mm && dd) r.lte = tashkentEndOfDay(yy, mm, dd);
      }
      return Object.keys(r).length > 0 ? r : null;
    }
    default:
      return null;
  }
};

// Audit KPI:
//   totalCalls         — umumiy AudioFile
//   outgoing           — direction = "outgoing"
//   incoming           — direction = "incoming"
//   firstCallCount     — lid bo'yicha birinchi qo'ng'iroq (distinct leadId)
//   repeatCallCount    — qayta qo'ng'iroq (totalCalls - firstCallCount)
//   avgDurationSec     — o'rtacha davomiylik (sekund)
//   avgTimeToContactHours — lid yaratilgan vaqtdan birinchi aloqaga chiqish (soat)
export const getAuditOverview = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const companyId = req.companyId!;
    const period = (req.query.period as string) || "month";
    const dateFrom = req.query.dateFrom as string | undefined;
    const dateTo = req.query.dateTo as string | undefined;
    const managerId = req.query.managerId as string | undefined;
    const parseCsv = (v: unknown): string[] =>
      typeof v === "string" && v.trim().length > 0
        ? v.split(",").map((s) => s.trim()).filter(Boolean)
        : [];
    const managerIds = parseCsv(req.query.managerIds);
    const pipelines = parseCsv(req.query.pipelines);
    const sourceIds = parseCsv(req.query.sourceIds);

    const dateRange = getDateRange(period, dateFrom, dateTo);

    const where: Record<string, unknown> = { companyId };
    if (dateRange) where.createdAt = dateRange;
    if (managerId && managerId !== "all") where.managerId = managerId;
    else if (managerIds.length > 0) where.managerId = { in: managerIds };
    if (pipelines.length > 0) where.pipelineName = { in: pipelines };
    if (sourceIds.length > 0) where.sourceId = { in: sourceIds };

    // Hamma audio fayllar (no_audio placeholder'dan tashqari)
    const allAudios = await prisma.audioFile.findMany({
      where: { ...where, status: { not: "no_audio" } },
      select: {
        id: true,
        duration: true,
        direction: true,
        leadId: true,
        phoneNumber: true,
        leadCreatedAt: true,
        firstContactAt: true,
        createdAt: true,
        status: true,
      },
    });

    // Suhbat yo'q (voicemail / avtomat xabar) — KPI'dan chiqarib tashlanadi
    const noConversationCount = allAudios.filter((a) => a.status === "no_conversation").length;
    const audios = allAudios.filter((a) => a.status !== "no_conversation");

    const totalCalls = audios.length;
    const outgoing = audios.filter((a) => a.direction === "outgoing").length;
    const incoming = audios.filter((a) => a.direction === "incoming").length;

    // Davomiylik
    const durations = audios.map((a) => a.duration || 0).filter((d) => d > 0);
    const avgDurationSec =
      durations.length > 0
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : 0;
    const totalDurationSec = durations.reduce((a, b) => a + b, 0);

    // Birinchi / qayta qo'ng'iroq — leadId yoki telefon raqam bo'yicha
    // leadId bo'lsa → leadId, aks holda telefon raqam — mijozni aniqlash uchun
    const keyFor = (a: { leadId: number | null; phoneNumber: string | null }): string | null => {
      if (a.leadId != null) return `L:${a.leadId}`;
      if (a.phoneNumber) return `P:${a.phoneNumber}`;
      return null;
    };
    const firstPerKey = new Map<string, Date>();
    let callsWithKey = 0;
    for (const a of audios) {
      const k = keyFor(a);
      if (!k) continue;
      callsWithKey += 1;
      const prev = firstPerKey.get(k);
      if (!prev || a.createdAt < prev) firstPerKey.set(k, a.createdAt);
    }
    const firstCallCount = firstPerKey.size;
    const repeatCallCount = Math.max(0, callsWithKey - firstCallCount);

    // O'rtacha lidga aloqaga chiqish vaqti (soat):
    // SHU DAVRDA YARATILGAN lidlar uchun: firstContactAt - leadCreatedAt
    // Sales sahifasi bilan AYNAN bir xil — barcha "leadCreatedAt in range" lidlar,
    // birinchi aloqasi qachon bo'lsa ham (audio yo'q lidlar ham hisoblanadi).
    const auditAudioLeadFilter: Record<string, unknown> = { companyId };
    if (managerId && managerId !== "all") auditAudioLeadFilter.managerId = managerId;
    else if (managerIds.length > 0) auditAudioLeadFilter.managerId = { in: managerIds };
    if (pipelines.length > 0) auditAudioLeadFilter.pipelineName = { in: pipelines };
    if (sourceIds.length > 0) auditAudioLeadFilter.sourceId = { in: sourceIds };

    const audioByLead = await prisma.audioFile.findMany({
      where: {
        ...auditAudioLeadFilter,
        firstContactAt: { not: null },
        leadCreatedAt: dateRange ? dateRange : { not: null },
        leadId: { not: null },
      },
      select: { leadId: true, leadCreatedAt: true, firstContactAt: true },
    });

    const firstContactByLead = new Map<
      number,
      { created: Date; first: Date }
    >();
    for (const a of audioByLead) {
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
    const avgTimeToContactHours =
      contactGapsHrs.length > 0
        ? Math.round(
            (contactGapsHrs.reduce((a, b) => a + b, 0) / contactGapsHrs.length) *
              10
          ) / 10
        : 0;

    // Umumiy lid soni — Sales sahifasi bilan AYNAN bir xil:
    // AmoCRM bo'lsa → SalesLead jadvalidan davrda yaratilgan lidlar
    // Bitrix bo'lsa → Lead jadvalidan
    const hasAmoCredential = await prisma.amoCredential.findUnique({
      where: { companyId },
      select: { id: true },
    });

    let totalLeadsCount: number;
    if (hasAmoCredential) {
      const slWhere: Record<string, unknown> = { companyId };
      if (dateRange) slWhere.leadCreatedAt = dateRange;
      if (managerId && managerId !== "all") slWhere.responsibleManagerId = managerId;
      else if (managerIds.length > 0) slWhere.responsibleManagerId = { in: managerIds };
      // Note: SalesLead'da pipelineId mavjud, lekin pipelines (nomlar) bilan join shart
      // emas — bu parameter Audit'da odatda nameByName bilan ishlatilmaydi
      totalLeadsCount = await prisma.salesLead.count({ where: slWhere });
    } else {
      const leadWhere: Record<string, unknown> = { companyId };
      if (dateRange) leadWhere.dateCreate = dateRange;
      if (managerId && managerId !== "all") leadWhere.responsibleManagerId = managerId;
      else if (managerIds.length > 0) leadWhere.responsibleManagerId = { in: managerIds };
      if (sourceIds.length > 0) leadWhere.sourceId = { in: sourceIds };
      totalLeadsCount = await prisma.lead.count({ where: leadWhere });
    }

    success(res, {
      period: {
        key: period,
        from: dateRange?.gte?.toISOString() || null,
        to: dateRange?.lte?.toISOString() || null,
      },
      kpis: {
        totalCalls,
        outgoing,
        incoming,
        firstCallCount,
        repeatCallCount,
        avgDurationSec,
        totalDurationSec,
        avgTimeToContactHours,
        contactSampleCount: contactGapsHrs.length,
        totalLeadsCount,
        noConversationCount,
      },
    });
  } catch (err) {
    console.error("Audit overview error:", err);
    error(res, "Audit statistikasini olishda xatolik");
  }
};
