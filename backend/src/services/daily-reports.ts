/**
 * Kunlik Telegram avtomat hisobotlar — 20:10 Toshkent vaqti.
 *
 * EDIT-006: Umumiy ko'rsatkichlar — Konversiya, To'liq sotuv soni, Qisman sotuv,
 *           Ishlanayotgan lid, Lost, Bugun tushgan summa.
 * EDIT-007: Har sotuvchi uchun alohida hisobot — kunlik to'liq/qisman/ishlanayotgan/lost +
 *           bugun tushgan summa.
 * EDIT-008: Auditi avtomat — har sotuvchi uchun bugungi audit ballari (qayta yoqilgan).
 * EDIT-009: 9 kunlik xulosa — Claude/Gemini orqali so'nggi 9 kun audiolari xulosasi
 *           (narx e'lon qilingandan keyin tortib ketgan'lar, qayta qo'ng'iroq va'da bergan'lar).
 *
 * Logika sales.controller.ts'dagi semanticId ("S"=won, "F"=lost), isPartialPayment,
 * isSale, saleClosedAt/paymentDate, saleResponsibleManagerId — bilan to'liq mos.
 */
import { prisma } from "../utils/prisma";
import { sendRawMessage } from "./telegram";
import { VertexAI } from "@google-cloud/vertexai";
import axios from "axios";

// Tashkent timezone helperlari
const TASHKENT_OFFSET_HOURS = 5;

const nowInTashkent = (): Date => {
  const utcNow = Date.now();
  return new Date(utcNow + TASHKENT_OFFSET_HOURS * 3600 * 1000);
};

const tashkentStartOfDay = (y: number, m: number, d: number): Date =>
  new Date(Date.UTC(y, m - 1, d, -TASHKENT_OFFSET_HOURS, 0, 0));

const tashkentEndOfDay = (y: number, m: number, d: number): Date =>
  new Date(Date.UTC(y, m - 1, d, 23 - TASHKENT_OFFSET_HOURS, 59, 59, 999));

const getTodayRangeTashkent = (): { start: Date; end: Date } => {
  const tNow = nowInTashkent();
  const y = tNow.getUTCFullYear();
  const m = tNow.getUTCMonth() + 1;
  const d = tNow.getUTCDate();
  return {
    start: tashkentStartOfDay(y, m, d),
    end: tashkentEndOfDay(y, m, d),
  };
};

const formatSum = (n: number): string => {
  if (!n) return "0";
  return Math.round(n).toLocaleString("ru-RU").replace(/ /g, " ");
};

const MAX_REALISTIC_PRICE_UZS = 100_000_000;
const cleanPrice = (p: number | null | undefined): number => {
  const n = Number(p) || 0;
  if (n < 0) return 0;
  if (n > MAX_REALISTIC_PRICE_UZS) return 0;
  return n;
};

// ─── Bugungi kompaniya statistikasi ─────────────────────────────────────

interface DailyCompanyStats {
  date: string; // YYYY-MM-DD
  fullSalesCount: number; // To'liq sotuv (isSale=true, isPartialPayment=false)
  partialSalesCount: number; // Qisman sotuv (isPartialPayment=true)
  inProgressCount: number; // Ishlanayotgan lid (open, semanticId NOT IN S,F)
  lostCount: number; // Lost (semanticId="F")
  totalSalesAmount: number; // Bugun tushgan summa (full + partial revenue)
  totalLeadCount: number; // Bugun yaratilgan lidlar (konversiya bazasi)
  conversionRate: number; // sotuvlar / lidlar (%)
}

const computeDailyCompanyStats = async (
  companyId: string,
  start: Date,
  end: Date,
): Promise<DailyCompanyStats> => {
  // Aktiv menejerlar (faqat ular sotuvini sanash)
  const activeMgrs = await prisma.manager.findMany({
    where: { companyId, isActive: true },
    select: { id: true },
  });
  const activeIds = activeMgrs.map((m) => m.id);

  // 1. To'liq sotuv — isSale=true, isPartialPayment=false, paymentDate yoki closedAt bugun
  const fullWonRows = await prisma.salesLead.findMany({
    where: {
      companyId,
      isSale: true,
      isPartialPayment: false,
      responsibleManagerId: { in: activeIds },
      OR: [
        { paymentDate: { gte: start, lte: end } },
        { AND: [{ paymentDate: null }, { closedAt: { gte: start, lte: end } }] },
      ],
    },
    select: { leadId: true, price: true },
  });
  // Dedup
  const fullIds = new Set<number>();
  let fullRevenue = 0;
  for (const r of fullWonRows) {
    if (fullIds.has(r.leadId)) continue;
    fullIds.add(r.leadId);
    fullRevenue += cleanPrice(r.price);
  }
  const fullSalesCount = fullIds.size;

  // 2. Qisman sotuv — isPartialPayment=true bugun (closed yoki created)
  const partialClosedRows = await prisma.salesLead.findMany({
    where: {
      companyId,
      isPartialPayment: true,
      semanticId: { in: ["S", "F"] },
      responsibleManagerId: { in: activeIds },
      closedAt: { gte: start, lte: end },
    },
    select: { leadId: true, price: true },
  });
  const partialOpenRows = await prisma.salesLead.findMany({
    where: {
      companyId,
      isPartialPayment: true,
      semanticId: { notIn: ["S", "F"] },
      responsibleManagerId: { in: activeIds },
      leadCreatedAt: { gte: start, lte: end },
    },
    select: { leadId: true, price: true },
  });
  const partialIds = new Set<number>();
  let partialRevenue = 0;
  for (const r of [...partialClosedRows, ...partialOpenRows]) {
    if (partialIds.has(r.leadId)) continue;
    partialIds.add(r.leadId);
    partialRevenue += cleanPrice(r.price);
  }
  const partialSalesCount = partialIds.size;

  // 3. Ishlanayotgan lidlar — bugun yaratilgan, hali yopilmagan (semanticId NOT IN S/F)
  // AmoCRM rejimida semanticId yo'q bo'lishi mumkin, shuning uchun closedAt IS NULL bilan ham OR
  const inProgressCount = await prisma.salesLead.count({
    where: {
      companyId,
      responsibleManagerId: { in: activeIds },
      leadCreatedAt: { gte: start, lte: end },
      OR: [{ semanticId: { notIn: ["S", "F"] } }, { closedAt: null }],
    },
  });

  // 4. Lost — bugun yopilgan, isSale=false (semanticId="F" yoki closedAt bor + isSale=false)
  const lostCount = await prisma.salesLead.count({
    where: {
      companyId,
      responsibleManagerId: { in: activeIds },
      isSale: false,
      closedAt: { gte: start, lte: end },
    },
  });

  // 5. Jami lidlar (konversiya bazasi) — bugun yaratilgan
  const totalLeadCount = await prisma.salesLead.count({
    where: {
      companyId,
      responsibleManagerId: { in: activeIds },
      leadCreatedAt: { gte: start, lte: end },
    },
  });

  const totalSalesCount = fullSalesCount + partialSalesCount;
  const conversionRate =
    totalLeadCount > 0
      ? Math.round((totalSalesCount / totalLeadCount) * 100 * 10) / 10
      : 0;

  const today = nowInTashkent();
  const yyyy = today.getUTCFullYear();
  const mm = String(today.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(today.getUTCDate()).padStart(2, "0");

  return {
    date: `${yyyy}-${mm}-${dd}`,
    fullSalesCount,
    partialSalesCount,
    inProgressCount,
    lostCount,
    totalSalesAmount: fullRevenue + partialRevenue,
    totalLeadCount,
    conversionRate,
  };
};

// ─── EDIT-006: Umumiy kompaniya hisoboti ─────────────────────────────────

export const sendUmumiyReport = async (): Promise<void> => {
  console.log("[DailyReports] EDIT-006 Umumiy hisobot boshlanmoqda...");
  try {
    const companies = await prisma.company.findMany({
      where: {
        isActive: true,
        telegramEnabled: true,
        telegramId: { not: null },
      },
      select: { id: true, name: true, telegramId: true },
    });

    const { start, end } = getTodayRangeTashkent();

    for (const company of companies) {
      try {
        const stats = await computeDailyCompanyStats(company.id, start, end);

        // Agar bugun hech narsa bo'lmagan bo'lsa — yuborilmaydi
        if (
          stats.fullSalesCount === 0 &&
          stats.partialSalesCount === 0 &&
          stats.inProgressCount === 0 &&
          stats.lostCount === 0 &&
          stats.totalLeadCount === 0
        ) {
          console.log(
            `[DailyReports] ${company.name}: bugun aktivlik yo'q — yuborilmaydi`,
          );
          continue;
        }

        const message = `KUNLIK UMUMIY HISOBOT — ${stats.date}
${company.name}

Konversiya: ${stats.conversionRate}%
To'liq sotuv: ${stats.fullSalesCount} ta
Qisman sotuv: ${stats.partialSalesCount} ta
Ishlanayotgan lid: ${stats.inProgressCount} ta
Lost: ${stats.lostCount} ta
Yangi lidlar: ${stats.totalLeadCount} ta

Bugun tushgan summa: ${formatSum(stats.totalSalesAmount)} so'm`;

        await sendRawMessage(company.telegramId!, message);
        console.log(`[DailyReports] EDIT-006 yuborildi: ${company.name}`);
      } catch (err) {
        console.error(
          `[DailyReports] EDIT-006 ${company.name} xato:`,
          (err as Error).message,
        );
      }
    }
  } catch (err) {
    console.error("[DailyReports] EDIT-006 global xato:", err);
  }
};

// ─── EDIT-007: Har sotuvchi uchun alohida hisobot ────────────────────────

interface DailyManagerStats {
  managerId: string;
  managerName: string;
  fullSalesCount: number;
  partialSalesCount: number;
  inProgressCount: number;
  lostCount: number;
  totalSalesAmount: number;
}

const computeDailyManagerStats = async (
  companyId: string,
  start: Date,
  end: Date,
): Promise<DailyManagerStats[]> => {
  const activeMgrs = await prisma.manager.findMany({
    where: { companyId, isActive: true },
    select: { id: true, name: true },
  });

  const result: DailyManagerStats[] = [];

  for (const mgr of activeMgrs) {
    // To'liq sotuv (won, not partial)
    const fullWonRows = await prisma.salesLead.findMany({
      where: {
        companyId,
        responsibleManagerId: mgr.id,
        isSale: true,
        isPartialPayment: false,
        OR: [
          { paymentDate: { gte: start, lte: end } },
          { AND: [{ paymentDate: null }, { closedAt: { gte: start, lte: end } }] },
        ],
      },
      select: { leadId: true, price: true },
    });
    const fullIds = new Set<number>();
    let fullRevenue = 0;
    for (const r of fullWonRows) {
      if (fullIds.has(r.leadId)) continue;
      fullIds.add(r.leadId);
      fullRevenue += cleanPrice(r.price);
    }
    const fullSalesCount = fullIds.size;

    // Qisman sotuv
    const partialClosed = await prisma.salesLead.findMany({
      where: {
        companyId,
        responsibleManagerId: mgr.id,
        isPartialPayment: true,
        semanticId: { in: ["S", "F"] },
        closedAt: { gte: start, lte: end },
      },
      select: { leadId: true, price: true },
    });
    const partialOpen = await prisma.salesLead.findMany({
      where: {
        companyId,
        responsibleManagerId: mgr.id,
        isPartialPayment: true,
        semanticId: { notIn: ["S", "F"] },
        leadCreatedAt: { gte: start, lte: end },
      },
      select: { leadId: true, price: true },
    });
    const partialIds = new Set<number>();
    let partialRevenue = 0;
    for (const r of [...partialClosed, ...partialOpen]) {
      if (partialIds.has(r.leadId)) continue;
      partialIds.add(r.leadId);
      partialRevenue += cleanPrice(r.price);
    }
    const partialSalesCount = partialIds.size;

    // Ishlanayotgan
    const inProgressCount = await prisma.salesLead.count({
      where: {
        companyId,
        responsibleManagerId: mgr.id,
        leadCreatedAt: { gte: start, lte: end },
        OR: [{ semanticId: { notIn: ["S", "F"] } }, { closedAt: null }],
      },
    });

    // Lost
    const lostCount = await prisma.salesLead.count({
      where: {
        companyId,
        responsibleManagerId: mgr.id,
        isSale: false,
        closedAt: { gte: start, lte: end },
      },
    });

    result.push({
      managerId: mgr.id,
      managerName: mgr.name,
      fullSalesCount,
      partialSalesCount,
      inProgressCount,
      lostCount,
      totalSalesAmount: fullRevenue + partialRevenue,
    });
  }

  return result;
};

export const sendPerSalesmanReport = async (): Promise<void> => {
  console.log("[DailyReports] EDIT-007 Per sotuvchi hisobot boshlanmoqda...");
  try {
    const companies = await prisma.company.findMany({
      where: {
        isActive: true,
        telegramEnabled: true,
        telegramId: { not: null },
      },
      select: { id: true, name: true, telegramId: true },
    });

    const { start, end } = getTodayRangeTashkent();

    for (const company of companies) {
      try {
        const mgrStats = await computeDailyManagerStats(company.id, start, end);

        // Faqat bugun aktiv bo'lganlar (kamida 1 ta lid yoki sotuv)
        const activeStats = mgrStats.filter(
          (m) =>
            m.fullSalesCount > 0 ||
            m.partialSalesCount > 0 ||
            m.inProgressCount > 0 ||
            m.lostCount > 0,
        );

        if (activeStats.length === 0) {
          console.log(
            `[DailyReports] ${company.name}: bugun aktiv menejer yo'q`,
          );
          continue;
        }

        // Eng yuqori savdo summasidan tartibga solamiz
        activeStats.sort((a, b) => b.totalSalesAmount - a.totalSalesAmount);

        const today = nowInTashkent();
        const dateStr = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}-${String(today.getUTCDate()).padStart(2, "0")}`;

        const lines: string[] = [];
        lines.push(`KUNLIK MENEJERLAR HISOBOTI — ${dateStr}`);
        lines.push(company.name);
        lines.push("");

        for (const m of activeStats) {
          lines.push(`${m.managerName}`);
          lines.push(`  To'liq: ${m.fullSalesCount} | Qisman: ${m.partialSalesCount} | Ishlanayotgan: ${m.inProgressCount} | Lost: ${m.lostCount}`);
          lines.push(`  Bugun tushgan: ${formatSum(m.totalSalesAmount)} so'm`);
          lines.push("");
        }

        await sendRawMessage(company.telegramId!, lines.join("\n"));
        console.log(`[DailyReports] EDIT-007 yuborildi: ${company.name}`);
      } catch (err) {
        console.error(
          `[DailyReports] EDIT-007 ${company.name} xato:`,
          (err as Error).message,
        );
      }
    }
  } catch (err) {
    console.error("[DailyReports] EDIT-007 global xato:", err);
  }
};

// ─── EDIT-008: Audit avtomat hisobot (qayta yoqildi) ─────────────────────

interface DailyAuditStats {
  managerName: string;
  totalCalls: number;
  analyzedCalls: number;
  avgScore: number;
  topScore: number;
  worstScore: number;
}

const computeDailyAuditStats = async (
  companyId: string,
  start: Date,
  end: Date,
): Promise<DailyAuditStats[]> => {
  const activeMgrs = await prisma.manager.findMany({
    where: { companyId, isActive: true },
    select: { id: true, name: true },
  });

  const audioFiles = await prisma.audioFile.findMany({
    where: {
      companyId,
      managerId: { in: activeMgrs.map((m) => m.id) },
      status: "done",
      createdAt: { gte: start, lte: end },
    },
    include: {
      analysis: { select: { overallScore: true } },
      manager: { select: { id: true, name: true } },
    },
  });

  const byMgr = new Map<
    string,
    { name: string; scores: number[]; total: number }
  >();
  for (const mgr of activeMgrs) {
    byMgr.set(mgr.id, { name: mgr.name, scores: [], total: 0 });
  }

  for (const f of audioFiles) {
    if (!f.manager) continue;
    const m = byMgr.get(f.manager.id);
    if (!m) continue;
    m.total += 1;
    if (f.analysis?.overallScore != null) {
      m.scores.push(f.analysis.overallScore);
    }
  }

  const result: DailyAuditStats[] = [];
  for (const [, val] of byMgr) {
    if (val.total === 0) continue;
    const avg =
      val.scores.length > 0
        ? Math.round(val.scores.reduce((a, b) => a + b, 0) / val.scores.length)
        : 0;
    const top = val.scores.length > 0 ? Math.max(...val.scores) : 0;
    const worst = val.scores.length > 0 ? Math.min(...val.scores) : 0;
    result.push({
      managerName: val.name,
      totalCalls: val.total,
      analyzedCalls: val.scores.length,
      avgScore: avg,
      topScore: top,
      worstScore: worst,
    });
  }

  return result;
};

export const sendAuditReport = async (): Promise<void> => {
  console.log("[DailyReports] EDIT-008 Audit hisobot boshlanmoqda...");
  try {
    const companies = await prisma.company.findMany({
      where: {
        isActive: true,
        telegramEnabled: true,
        telegramId: { not: null },
      },
      select: { id: true, name: true, telegramId: true },
    });

    const { start, end } = getTodayRangeTashkent();

    for (const company of companies) {
      try {
        const stats = await computeDailyAuditStats(company.id, start, end);
        if (stats.length === 0) {
          console.log(
            `[DailyReports] ${company.name}: bugun audit ma'lumoti yo'q`,
          );
          continue;
        }

        stats.sort((a, b) => b.avgScore - a.avgScore);

        const today = nowInTashkent();
        const dateStr = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}-${String(today.getUTCDate()).padStart(2, "0")}`;

        const lines: string[] = [];
        lines.push(`KUNLIK AUDIT HISOBOTI — ${dateStr}`);
        lines.push(company.name);
        lines.push("");

        const teamScores = stats.flatMap((s) =>
          s.analyzedCalls > 0 ? [s.avgScore] : [],
        );
        const teamAvg =
          teamScores.length > 0
            ? Math.round(teamScores.reduce((a, b) => a + b, 0) / teamScores.length)
            : 0;
        lines.push(`Jamoa o'rtacha ball: ${teamAvg}/100`);
        lines.push("");

        for (const s of stats) {
          lines.push(`${s.managerName}`);
          lines.push(`  Qo'ng'iroqlar: ${s.totalCalls} | Tahlil qilingan: ${s.analyzedCalls}`);
          if (s.analyzedCalls > 0) {
            lines.push(`  O'rtacha: ${s.avgScore} | Top: ${s.topScore} | Past: ${s.worstScore}`);
          } else {
            lines.push(`  (Hozircha tahlil qilingan audio yo'q)`);
          }
          lines.push("");
        }

        await sendRawMessage(company.telegramId!, lines.join("\n"));
        console.log(`[DailyReports] EDIT-008 yuborildi: ${company.name}`);
      } catch (err) {
        console.error(
          `[DailyReports] EDIT-008 ${company.name} xato:`,
          (err as Error).message,
        );
      }
    }
  } catch (err) {
    console.error("[DailyReports] EDIT-008 global xato:", err);
  }
};

// ─── EDIT-009: 9 kunlik AI xulosa ─────────────────────────────────────────

const MODEL_GEMINI = "gemini-2.5-flash";
const VERTEX_PROJECT = process.env.VERTEX_PROJECT || "big-quanta-469517-h6";
const VERTEX_LOCATION = process.env.VERTEX_LOCATION || "us-central1";

interface NineDayContext {
  totalCalls: number;
  priceDropOff: Array<{ phone: string | null; managerName: string; phrase: string }>;
  callbackPromises: Array<{ phone: string | null; managerName: string; phrase: string }>;
  argumentDropOff: Array<{ phone: string | null; managerName: string; phrase: string }>;
}

const collectNineDayContext = async (
  companyId: string,
  daysBack: number = 9,
): Promise<NineDayContext> => {
  const since = new Date();
  since.setDate(since.getDate() - daysBack);

  const activeMgrs = await prisma.manager.findMany({
    where: { companyId, isActive: true },
    select: { id: true },
  });

  const files = await prisma.audioFile.findMany({
    where: {
      companyId,
      managerId: { in: activeMgrs.map((m) => m.id) },
      status: "done",
      createdAt: { gte: since },
    },
    include: {
      analysis: {
        select: {
          summary: true,
          objections: true,
          requiresFollowup: true,
          followupReason: true,
          followupPhrase: true,
          errors: true,
        },
      },
      manager: { select: { name: true } },
    },
    take: 500, // safety cap
  });

  const priceDropOff: NineDayContext["priceDropOff"] = [];
  const callbackPromises: NineDayContext["callbackPromises"] = [];
  const argumentDropOff: NineDayContext["argumentDropOff"] = [];

  for (const f of files) {
    if (!f.analysis) continue;
    const mgrName = f.manager?.name || "Noma'lum";
    const phone = f.phoneNumber;

    // 1) Qayta qo'ng'iroq va'da berganlar
    if (f.analysis.requiresFollowup) {
      const phrase = (f.analysis.followupPhrase || "").slice(0, 150);
      callbackPromises.push({
        phone,
        managerName: mgrName,
        phrase: phrase || `Sabab: ${f.analysis.followupReason || "—"}`,
      });
    }

    // 2) Narx e'lon qilingandan keyin tortib ketgan'lar
    // Objections ichida "Narx" turi bor + isSale=false bo'lgan audio'lar
    const objections = (f.analysis.objections as Array<{ type?: string; phrase?: string; quote?: string }>) || [];
    const priceObj = objections.find((o) =>
      (o.type || "").toLowerCase().includes("narx") ||
      (o.type || "").toLowerCase().includes("qimmat") ||
      (o.type || "").toLowerCase().includes("price"),
    );
    if (priceObj && (f as any).isSale !== true) {
      const phrase = (priceObj.quote || priceObj.phrase || priceObj.type || "narx e'tirozi").slice(0, 150);
      priceDropOff.push({ phone, managerName: mgrName, phrase });
    }

    // 3) Bahsdan tortib ketganlar — errors ichida "E'tirozga javob berilmadi" yoki "Yakunlash zaif"
    const errors = (f.analysis.errors as Array<{ type?: string; description?: string }>) || [];
    const argErr = errors.find((e) => {
      const t = (e.type || "").toLowerCase();
      return t.includes("e'tiroz") || t.includes("yakunla") || t.includes("argument");
    });
    if (argErr) {
      const phrase = (argErr.description || argErr.type || "bahsdan voz kechgan").slice(0, 150);
      argumentDropOff.push({ phone, managerName: mgrName, phrase });
    }
  }

  return {
    totalCalls: files.length,
    priceDropOff: priceDropOff.slice(0, 20),
    callbackPromises: callbackPromises.slice(0, 20),
    argumentDropOff: argumentDropOff.slice(0, 20),
  };
};

interface AISummaryResult {
  text: string;
  source: "anthropic" | "gemini" | "fallback";
}

const generateAISummary = async (
  ctx: NineDayContext,
  daysBack: number,
): Promise<AISummaryResult> => {
  const prompt = `Sen O'zbekiston bozoridagi sotuv jamoasi uchun ROP/admin'ga so'nggi ${daysBack} kunlik qo'ng'iroqlar xulosasini yozyapsan.

Quyidagi ma'lumotlar bor:
- Jami tahlil qilingan qo'ng'iroqlar: ${ctx.totalCalls}
- Narx e'lon qilingandan keyin tortib ketgan mijozlar (${ctx.priceDropOff.length} ta): ${JSON.stringify(ctx.priceDropOff.slice(0, 10), null, 2)}
- Qayta qo'ng'iroq va'da berganlar (${ctx.callbackPromises.length} ta): ${JSON.stringify(ctx.callbackPromises.slice(0, 10), null, 2)}
- Bahsdan tortib ketganlar (${ctx.argumentDropOff.length} ta): ${JSON.stringify(ctx.argumentDropOff.slice(0, 10), null, 2)}

Vazifang: ROP'ga ${daysBack} kunlik xulosa yoz (200-300 so'z, O'zbek tilida, oddiy matn, formatlash yo'q).
- Trend va patternlarni ko'rsat
- Eng muhim 3 ta diqqat joyini ayt
- Aniq menejerlar va misollarni keltir
- Bugungi kun alohida ajratilsin

Faqat oddiy matn qaytar, JSON emas, markdown emas.`;

  // 1) Anthropic API (agar key bo'lsa)
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (anthropicKey) {
    try {
      const resp = await axios.post(
        "https://api.anthropic.com/v1/messages",
        {
          model: "claude-3-5-sonnet-20241022",
          max_tokens: 1024,
          messages: [{ role: "user", content: prompt }],
        },
        {
          headers: {
            "x-api-key": anthropicKey,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
          },
          timeout: 60000,
        },
      );
      const text = resp.data?.content?.[0]?.text;
      if (text && typeof text === "string") {
        return { text: text.trim(), source: "anthropic" };
      }
    } catch (err) {
      console.error(
        "[DailyReports] EDIT-009 Anthropic xato:",
        (err as Error).message,
      );
    }
  }

  // 2) Gemini fallback
  try {
    const vertexAi = new VertexAI({
      project: VERTEX_PROJECT,
      location: VERTEX_LOCATION,
    });
    const model = vertexAi.getGenerativeModel({
      model: MODEL_GEMINI,
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 1024,
      },
    });
    const resp = await model.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
    });
    const text = resp.response.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text && typeof text === "string") {
      return { text: text.trim(), source: "gemini" };
    }
  } catch (err) {
    console.error(
      "[DailyReports] EDIT-009 Gemini xato:",
      (err as Error).message,
    );
  }

  // 3) Fallback — statik xulosa
  const fallback = `So'nggi ${daysBack} kunda jami ${ctx.totalCalls} qo'ng'iroq tahlil qilindi.

Narx e'lon qilingandan keyin tortib ketgan mijozlar: ${ctx.priceDropOff.length} ta.
Qayta qo'ng'iroq va'da bergan mijozlar: ${ctx.callbackPromises.length} ta — ular bilan darhol bog'laning.
Bahsdan tortib ketgan suhbatlar: ${ctx.argumentDropOff.length} ta — e'tiroz texnikasi treningi kerak.

AI xulosa generatsiya qilib bo'lmadi (ANTHROPIC_API_KEY va Gemini API'ga ulanish yo'q).`;
  return { text: fallback, source: "fallback" };
};

export const send9DaySummary = async (): Promise<void> => {
  console.log("[DailyReports] EDIT-009 9-kunlik xulosa boshlanmoqda...");
  try {
    const companies = await prisma.company.findMany({
      where: {
        isActive: true,
        telegramEnabled: true,
        telegramId: { not: null },
      },
      select: { id: true, name: true, telegramId: true },
    });

    for (const company of companies) {
      try {
        const ctx = await collectNineDayContext(company.id, 9);
        if (ctx.totalCalls === 0) {
          console.log(
            `[DailyReports] ${company.name}: 9 kunda tahlil qilingan audio yo'q`,
          );
          continue;
        }

        const summary = await generateAISummary(ctx, 9);

        const today = nowInTashkent();
        const dateStr = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}-${String(today.getUTCDate()).padStart(2, "0")}`;

        const header = `9-KUNLIK AI XULOSA — ${dateStr}
${company.name}
(${ctx.totalCalls} qo'ng'iroq, AI: ${summary.source})

`;

        await sendRawMessage(company.telegramId!, header + summary.text);
        console.log(
          `[DailyReports] EDIT-009 yuborildi: ${company.name} (source: ${summary.source})`,
        );
      } catch (err) {
        console.error(
          `[DailyReports] EDIT-009 ${company.name} xato:`,
          (err as Error).message,
        );
      }
    }
  } catch (err) {
    console.error("[DailyReports] EDIT-009 global xato:", err);
  }
};
