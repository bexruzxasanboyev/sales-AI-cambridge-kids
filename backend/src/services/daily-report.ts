/**
 * Kunlik hisobot — 20:00 da ROP va Admin (boshliq) telegramiga yuboriladi.
 *
 * ROP olishi kerak:
 *   - Jamoa bugungi sotuv + tahlil qilingan qo'ng'iroqlar
 *   - Eng zaif ko'nikma (eng past ball bergan mezon jamoa bo'yicha)
 *   - Shu ko'nikmani qanday oshirish — universal sotuv texnikasidan maslahat
 *   - Ingliz va o'zbek tilidagi YouTube video / resurslar
 *
 * Admin (boshliq) olishi kerak:
 *   - Jamoa umumiy ishlashi + sotuvlar
 *   - Top / pastki menejerlar
 *   - Umumiy jamoa zaif ko'nikmalari
 */
import { prisma } from "../utils/prisma";
import { VertexAI } from "@google-cloud/vertexai";

const MODEL = "gemini-2.5-flash";
const VERTEX_PROJECT = process.env.VERTEX_PROJECT || "big-quanta-469517-h6";
const VERTEX_LOCATION = process.env.VERTEX_LOCATION || "us-central1";

// ───────────────────────── Types ─────────────────────────

export interface ManagerStats {
  id: string;
  name: string;
  role: string;
  totalCalls: number;
  sales: number;
  avgScore: number;
}

export interface TeamStats {
  companyId: string;
  companyName: string;
  date: string; // YYYY-MM-DD
  totalCalls: number;
  totalSales: number;
  totalSalesAmount: number;
  avgScore: number;
  yesterdayAvgScore: number;
  growthPercent: number;
  managers: ManagerStats[];
  topPerformers: ManagerStats[];
  bottomPerformers: ManagerStats[];
  criteriaAverages: Array<{ name: string; avgScore: number; count: number }>;
  weakestSkills: Array<{ name: string; avgScore: number }>; // top-3 zaif
}

export interface RopReport {
  team: TeamStats;
  weakestSkill: { name: string; avgScore: number };
  strugglingManagers: string[]; // shu ko'nikmada past bo'lganlar
  advice: {
    text: string; // Gemini Flash tomonidan yaratilgan 3-4 jumlalik maslahat
    bookChapter: string;
    bookQuote: string;
  };
  resources: {
    youtubeEn: string;
    youtubeUz: string;
    searchEn: string;
    searchUz: string;
  };
}

// ───────────────────────── Team stats ─────────────────────────

export async function computeTeamStats(
  companyId: string,
  dateFrom: Date,
  dateTo: Date,
): Promise<TeamStats | null> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, name: true },
  });
  if (!company) return null;

  // Bugungi tahlil qilingan audio fayllar
  const files = await prisma.audioFile.findMany({
    where: {
      companyId,
      status: "done",
      createdAt: { gte: dateFrom, lt: dateTo },
    },
    include: {
      analysis: { select: { overallScore: true, criteria: true } },
      manager: { select: { id: true, name: true, role: true } },
    },
  });

  if (files.length === 0) {
    return {
      companyId,
      companyName: company.name,
      date: dateFrom.toISOString().split("T")[0],
      totalCalls: 0,
      totalSales: 0,
      totalSalesAmount: 0,
      avgScore: 0,
      yesterdayAvgScore: 0,
      growthPercent: 0,
      managers: [],
      topPerformers: [],
      bottomPerformers: [],
      criteriaAverages: [],
      weakestSkills: [],
    };
  }

  // Jami ball
  const scores = files.map((f) => f.analysis?.overallScore || 0);
  const avgScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);

  // Sotuvlar (category "sotuv" yoki sale_closed fieldi bor)
  const saleFiles = files.filter((f) => (f as any).saleClosedAt);
  const totalSales = saleFiles.length;
  const totalSalesAmount = 0; // narx alohida joyda — hozircha 0

  // Menejerlar bo'yicha agregatsiya
  const mgrMap = new Map<string, ManagerStats>();
  for (const f of files) {
    const m = f.manager;
    if (!m) continue;
    const cur = mgrMap.get(m.id) || {
      id: m.id,
      name: m.name,
      role: m.role || "sotuvchi",
      totalCalls: 0,
      sales: 0,
      avgScore: 0,
    };
    cur.totalCalls += 1;
    if ((f as any).saleClosedAt) cur.sales += 1;
    cur.avgScore += f.analysis?.overallScore || 0;
    mgrMap.set(m.id, cur);
  }
  const managers = Array.from(mgrMap.values()).map((m) => ({
    ...m,
    avgScore: m.totalCalls > 0 ? Math.round(m.avgScore / m.totalCalls) : 0,
  }));

  const sorted = [...managers].sort((a, b) => b.avgScore - a.avgScore);
  const topPerformers = sorted.slice(0, 3);
  const bottomPerformers = sorted.slice(-3).reverse();

  // Kechagi o'rtacha — o'sish foizi uchun
  const yesterdayStart = new Date(dateFrom);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  const yesterdayFiles = await prisma.audioFile.findMany({
    where: {
      companyId,
      status: "done",
      createdAt: { gte: yesterdayStart, lt: dateFrom },
    },
    select: { analysis: { select: { overallScore: true } } },
  });
  const ySc = yesterdayFiles.map((f) => f.analysis?.overallScore || 0);
  const yesterdayAvgScore = ySc.length > 0
    ? Math.round(ySc.reduce((a, b) => a + b, 0) / ySc.length)
    : 0;
  const growthPercent = yesterdayAvgScore > 0
    ? Math.round(((avgScore - yesterdayAvgScore) / yesterdayAvgScore) * 100)
    : 0;

  // Mezonlar bo'yicha jamoa o'rtacha
  const critAccum: Record<string, { sum: number; count: number }> = {};
  for (const f of files) {
    const crit = (f.analysis?.criteria as any) || {};
    for (const [name, val] of Object.entries(crit)) {
      const score = (val as any)?.score;
      if (typeof score !== "number") continue;
      if (!critAccum[name]) critAccum[name] = { sum: 0, count: 0 };
      critAccum[name].sum += score;
      critAccum[name].count += 1;
    }
  }
  const criteriaAverages = Object.entries(critAccum)
    .map(([name, v]) => ({
      name,
      avgScore: Math.round(v.sum / v.count),
      count: v.count,
    }))
    .sort((a, b) => a.avgScore - b.avgScore);

  // Eng zaif 3 ko'nikma
  const weakestSkills = criteriaAverages.slice(0, 3);

  return {
    companyId,
    companyName: company.name,
    date: dateFrom.toISOString().split("T")[0],
    totalCalls: files.length,
    totalSales,
    totalSalesAmount,
    avgScore,
    yesterdayAvgScore,
    growthPercent,
    managers,
    topPerformers,
    bottomPerformers,
    criteriaAverages,
    weakestSkills,
  };
}

// ───────────────────────── Skill resources map ─────────────────────────

interface SkillResource {
  chapter: string;
  enQuery: string;
  uzQuery: string;
}

// Jamoa ko'nikmalari (name key'lar case-insensitive, substring match) — universal texnikalar
const SKILL_RESOURCES: Record<string, SkillResource> = {
  salomlash: {
    chapter: "Birinchi 4 soniya — Rapport",
    enQuery: "first 4 seconds rapport sales call opening",
    uzQuery: "sotuvda birinchi taassurot qoldirish",
  },
  tanishu: {
    chapter: "Birinchi 4 soniya — Rapport",
    enQuery: "cold call introduction script",
    uzQuery: "sovuq qongiroq boshlash",
  },
  ehtiyoj: {
    chapter: "SOPRANO Discovery — kashfiyot savollar",
    enQuery: "sales discovery questions SPIN SOPRANO",
    uzQuery: "mijoz ehtiyojini aniqlash savollar",
  },
  "maqsad aniq": {
    chapter: "SOPRANO Discovery — ochiq savollar",
    enQuery: "open ended questions sales discovery",
    uzQuery: "mijozga togri savollar berish",
  },
  mahsulot: {
    chapter: "Taqdimot — Value Proposition",
    enQuery: "sales presentation value proposition technique",
    uzQuery: "mahsulot prezentatsiyasi sotuv",
  },
  taqdimot: {
    chapter: "Taqdimot — Storytelling",
    enQuery: "sales pitch technique storytelling features benefits",
    uzQuery: "sotuvchi taqdimot qilish",
  },
  etiroz: {
    chapter: "Looping (Doiraviy texnika)",
    enQuery: "looping objection handling sales technique",
    uzQuery: "etiroz bilan ishlash sotuv",
  },
  "e'tiroz": {
    chapter: "Looping (Doiraviy texnika)",
    enQuery: "looping objection handling sales technique",
    uzQuery: "etiroz bilan ishlash sotuv",
  },
  qarshili: {
    chapter: "Looping (Doiraviy texnika)",
    enQuery: "objection handling sales reframe",
    uzQuery: "etirozga javob berish",
  },
  narx: {
    chapter: "Narx e'tirozi — Price Anchor / Reframe",
    enQuery: "price objection handling reframe anchor",
    uzQuery: "narx etiroziga javob berish",
  },
  yopish: {
    chapter: "Yopish — Trial / Assumptive Close",
    enQuery: "trial close assumptive close sales technique",
    uzQuery: "sotuvni yakunlash texnikasi",
  },
  yakunla: {
    chapter: "Yopish — ABC (Always Be Closing)",
    enQuery: "ABC always be closing sales",
    uzQuery: "sotuvni yakunlashga olib borish",
  },
  "keyingi qadam": {
    chapter: "Commitment — Next step",
    enQuery: "sales next step commitment micro-yes",
    uzQuery: "sotuvda keyingi qadam belgilash",
  },
  kontek: {
    chapter: "Rapport — Tonality & Trust",
    enQuery: "sales tonality rapport trust building",
    uzQuery: "mijoz bilan ishonch ornatish",
  },
  tingla: {
    chapter: "Active listening — Mirror & Paraphrase",
    enQuery: "active listening mirror paraphrase sales",
    uzQuery: "mijozni faol tinglash",
  },
};

export function getSkillResources(skillName: string): RopReport["resources"] & { chapter: string } {
  const lower = skillName.toLowerCase();
  let match: SkillResource | null = null;
  for (const [key, val] of Object.entries(SKILL_RESOURCES)) {
    if (lower.includes(key)) {
      match = val;
      break;
    }
  }
  // Agar mos kelmasa — umumiy sotuv texnikasi
  if (!match) {
    match = {
      chapter: "Umumiy sotuv asoslari",
      enQuery: "sales fundamentals discovery objection closing",
      uzQuery: "sotuv texnikasi uzbek",
    };
  }

  const ytEn = `https://www.youtube.com/results?search_query=${encodeURIComponent(match.enQuery)}`;
  const ytUz = `https://www.youtube.com/results?search_query=${encodeURIComponent(match.uzQuery)}`;
  const gEn = `https://www.google.com/search?q=${encodeURIComponent(match.enQuery)}`;
  const gUz = `https://www.google.com/search?q=${encodeURIComponent(match.uzQuery)}`;

  return {
    chapter: match.chapter,
    youtubeEn: ytEn,
    youtubeUz: ytUz,
    searchEn: gEn,
    searchUz: gUz,
  };
}

// ───────────────────────── Gemini advice ─────────────────────────

export async function generateSkillAdvice(skillName: string, avgScore: number): Promise<{
  text: string;
  bookChapter: string;
  bookQuote: string;
}> {
  const fallback = {
    text: `Jamoangiz "${skillName}" ko'nikmasida o'rtacha ${avgScore}/100 ball olyapti. Ertaga ertalab 30 daqiqalik mashq seansi: har menejer 2 ta yangi qo'ng'iroqda shu ko'nikmaga aniq e'tibor bersin (transkriptdan misol bilan). Kunlik standuplerda 1 ta yutuq + 1 ta yo'qotilgan moment ko'rib chiqilsin.`,
    bookChapter: "Universal sotuv texnikasi",
    bookQuote: "",
  };

  try {
    const vertexAi = new VertexAI({ project: VERTEX_PROJECT, location: VERTEX_LOCATION });
    const model = vertexAi.getGenerativeModel({
      model: MODEL,
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 512,
        responseMimeType: "application/json",
      },
      systemInstruction: {
        role: "system",
        parts: [
          {
            text: `Sen senior sotuv treneri va coach. Sen MAHSULOTGA BOG'LIQ EMASSAN — universal sotuv asoslari (rapport, discovery, taqdimot, e'tiroz boshqarish, yopish) bilan ishlaysan.

UNIVERSAL TEXNIKALAR ROYXATI (advicelarda shu nomlardan birini ishlat):
- SOPRANO Discovery — Situation/Objective/Problem/Resources/Alternatives/Need/Outcome 7-bosqich kashfiyot
- Looping (Doiraviy texnika) — e'tirozni qaytarmasdan aniq sababini so'rash
- Mirror — mijoz oxirgi 2-3 so'zini qaytarib ko'proq ma'lumot olish
- Calibrated Question — "Qanday qilib?", "Nima sababdan?" ochiq savollar
- Reframe — e'tirozni boshqa nuqtai nazardan ko'rsatish
- Bridge — bir mavzudan ikkinchisiga yumshoq o'tish
- Tie-Down — "shundaymi?", "to'g'rimi?" bilan mikro-roziliklar
- Trial Close — yopishdan oldin sinov ("qaysi tarifni tanlagan bo'lardingiz?")
- Assumptive Close — sotuv bo'ldi deb tasdiqlash
- Price Anchor — narx aytishdan oldin yuqori ko'rsatkichni anchorlash
- Future Pacing — mijozga natijani tasavvur qildirish

Vazifang: Jamoa menejerlarining qaysi ko'nikmasi zaif ekanligi beriladi. Sen o'zbek tilida 3-4 jumlalik aniq, amaliy maslahat ber. Yuqoridagi UNIVERSAL TEXNIKALARDAN mos texnikani tanla va qisqa ta'rif/misol bilan asoslab ber.`,
          },
        ],
      },
    });

    const userPrompt = `Jamoa bugun "${skillName}" ko'nikmasida o'rtacha ${avgScore}/100 ball olgan. Bu ko'nikmani oshirish uchun aniq, amaliy maslahat ber. Mos UNIVERSAL TEXNIKA nomini va qisqa qo'llanma iqtibosini keltir.

FAQAT valid JSON qaytar:
{
  "text": "3-4 jumlalik o'zbek tilida aniq maslahat — ROP yoki jamoa yetakchisiga moslangan, amaliy harakatlar (ertaga nima qilish, hafta uchun amaliyot rejasi)",
  "bookChapter": "Universal texnika nomi (Looping / Mirror / Calibrated Question / SOPRANO Discovery va h.k.)",
  "bookQuote": "Shu texnikaning qisqa tarifi yoki real misol qo'llanma (1-2 jumla, o'zbek tilida)"
}`;

    const resp = await model.generateContent({
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    });
    const text = resp.response.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return fallback;
    const parsed = JSON.parse(match[0]);
    return {
      text: parsed.text || fallback.text,
      bookChapter: parsed.bookChapter || fallback.bookChapter,
      bookQuote: parsed.bookQuote || "",
    };
  } catch (err: any) {
    console.error("[daily-report] generateSkillAdvice error:", err?.message || err);
    return fallback;
  }
}

// ───────────────────────── Full reports ─────────────────────────

export async function buildRopReport(companyId: string): Promise<RopReport | null> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const team = await computeTeamStats(companyId, today, tomorrow);
  if (!team || team.totalCalls === 0) return null;

  const weakest = team.weakestSkills[0];
  if (!weakest) return null;

  // Qiynalayotgan menejerlar — shu ko'nikmada 60 dan past bo'lganlar
  const strugglingManagers: string[] = [];
  const files = await prisma.audioFile.findMany({
    where: {
      companyId,
      status: "done",
      createdAt: { gte: today, lt: tomorrow },
    },
    include: {
      analysis: { select: { criteria: true } },
      manager: { select: { id: true, name: true } },
    },
  });
  const mgrCritSum: Record<string, { sum: number; count: number; name: string }> = {};
  for (const f of files) {
    const crit = (f.analysis?.criteria as any) || {};
    const score = crit?.[weakest.name]?.score;
    if (typeof score !== "number" || !f.manager) continue;
    const cur = mgrCritSum[f.manager.id] || { sum: 0, count: 0, name: f.manager.name };
    cur.sum += score;
    cur.count += 1;
    mgrCritSum[f.manager.id] = cur;
  }
  for (const v of Object.values(mgrCritSum)) {
    const avg = v.count > 0 ? v.sum / v.count : 0;
    if (avg < 60) strugglingManagers.push(v.name);
  }

  const advice = await generateSkillAdvice(weakest.name, weakest.avgScore);
  const resources = getSkillResources(weakest.name);

  return {
    team,
    weakestSkill: { name: weakest.name, avgScore: weakest.avgScore },
    strugglingManagers,
    advice: {
      text: advice.text,
      bookChapter: advice.bookChapter || resources.chapter,
      bookQuote: advice.bookQuote,
    },
    resources,
  };
}

export async function buildAdminReport(companyId: string): Promise<TeamStats | null> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return computeTeamStats(companyId, today, tomorrow);
}
