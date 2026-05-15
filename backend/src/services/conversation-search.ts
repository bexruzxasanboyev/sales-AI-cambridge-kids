/**
 * Conversation Search / AI Q&A (B3-8)
 *
 * Manager tabiiy tilda savol beradi, tizim:
 *  1) Keyword'larni chiqaradi (Flash)
 *  2) Transkripsiyada qidiradi (PostgreSQL ILIKE)
 *  3) Topilgan har qo'ng'iroq uchun aniq kontekst + mijoz iborasi +
 *     menejer javobi + tavsiya yechimni Gemini Pro'dan JSON struktura olib qaytaradi.
 *  4) Dinamik statistika (umumiy soni, unique mijozlar, top iboralar).
 */

import { prisma } from "../utils/prisma";
import { GoogleGenAI } from "@google/genai";
import { safeParseJson } from "../utils/json-repair";

const FLASH_MODEL = "gemini-2.5-flash";
const PRO_MODEL = "gemini-2.5-pro";

function getAI(): GoogleGenAI {
  return new GoogleGenAI({
    vertexai: true,
    project: process.env.VERTEX_PROJECT || "big-quanta-469517-h6",
    location: process.env.VERTEX_LOCATION || "us-central1",
  });
}

export interface ConversationSearchSource {
  audioFileId: string;
  callDate: string | null;
  managerName: string | null;
  clientPhone: string | null;
  clientName: string | null;
  context: string;
  clientQuote: string | null;
  managerResponse: string | null;
  suggestedSolution: string;
  timestamp: string | null; // "MM:SS" — savolga mos moment
  matchedRef: number; // 1-based
}

export interface ConversationSearchStats {
  totalCalls: number;
  uniqueClients: number;
  uniqueManagers: number;
  topPhrases: Array<{ phrase: string; count: number }>;
}

export interface ConversationSearchResult {
  question: string;
  answer: string;
  sourceCount: number;
  stats: ConversationSearchStats;
  sources: ConversationSearchSource[];
}

/** Savoldan qidiruv keyword'larini chiqarish (o'zbek + rus sinonim). */
async function extractKeywords(question: string): Promise<string[]> {
  try {
    const ai = getAI();
    const result = await ai.models.generateContent({
      model: FLASH_MODEL,
      contents: `Quyidagi savoldan qo'ng'iroq transkripsiyasida qidirish uchun 3-5 ta asosiy keyword chiqar.
Faqat mazmunli so'zlar — "qaysi", "nima", "kim" kabi so'roq so'zlarini tashlab yubor.
O'zbek va rus tilidagi sinonimlarni ham qo'sh.

SAVOL: ${question}

JSON: {"keywords": ["so'z1", "so'z2", ...]}`,
      config: {
        temperature: 0,
        maxOutputTokens: 200,
        responseMimeType: "application/json",
      },
    });

    const text = result.text || "";
    const parsed = safeParseJson<{ keywords?: unknown }>(text);
    if (!parsed || !Array.isArray(parsed.keywords)) {
      return question.split(/\s+/).filter((w) => w.length > 3);
    }
    return parsed.keywords
      .filter((k): k is string => typeof k === "string" && k.trim().length > 0)
      .slice(0, 5);
  } catch (err) {
    console.error("[ConversationSearch] extractKeywords error:", (err as Error).message?.substring(0, 200));
    return question.split(/\s+/).filter((w) => w.length > 3);
  }
}

/** Keyword bo'yicha transkripsiyalarni qidirish. */
async function findCalls(
  companyId: string,
  keywords: string[],
  gte: Date | undefined,
  lte: Date | undefined,
  limit: number
): Promise<
  Array<{
    id: string;
    callDate: Date | null;
    phoneNumber: string | null;
    transcription: string | null;
    managerName: string | null;
  }>
> {
  if (keywords.length === 0) return [];

  const createdAtFilter: { gte?: Date; lte?: Date } = {};
  if (gte) createdAtFilter.gte = gte;
  if (lte) createdAtFilter.lte = lte;

  const orConditions = keywords.map((kw) => ({
    transcription: { contains: kw, mode: "insensitive" as const },
  }));

  const rows = await prisma.audioFile.findMany({
    where: {
      companyId,
      status: "done",
      ...(Object.keys(createdAtFilter).length > 0
        ? { createdAt: createdAtFilter }
        : {}),
      transcription: { not: null },
      OR: orConditions,
    },
    orderBy: { callDate: "desc" },
    take: limit,
    select: {
      id: true,
      callDate: true,
      phoneNumber: true,
      transcription: true,
      manager: { select: { name: true } },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    callDate: r.callDate,
    phoneNumber: r.phoneNumber,
    transcription: r.transcription,
    managerName: r.manager?.name || null,
  }));
}

interface PerCallJson {
  ref: number;
  context: string;
  clientQuote?: string | null;
  managerResponse?: string | null;
  suggestedSolution: string;
  clientName?: string | null;
  timestamp?: string | null;
}

interface StructuredJson {
  answer: string;
  topPhrases?: Array<{ phrase: string; count: number }>;
  perCall: PerCallJson[];
}

/**
 * Gemini Pro'ga bir marta chaqiriq: umumiy javob + per-call tahlil + top iboralar.
 */
async function generateStructured(
  question: string,
  calls: Array<{
    id: string;
    transcription: string | null;
    managerName: string | null;
    callDate: Date | null;
  }>
): Promise<StructuredJson> {
  if (calls.length === 0) {
    return {
      answer: "Topilmadi — savol bo'yicha qo'ng'iroqlar bazada yo'q yoki keyword mos kelmadi.",
      topPhrases: [],
      perCall: [],
    };
  }

  const digest = calls
    .slice(0, 10)
    .map((c, i) => {
      const date = c.callDate?.toISOString().slice(0, 10) || "—";
      return `[QONGIROQ ${i + 1}] sana: ${date} — menejer: ${c.managerName || "—"}
TRANSKRIPT:
${(c.transcription || "").slice(0, 3500)}`;
    })
    .join("\n\n===\n\n");

  const prompt = `Sen sotuv analitigisan — Google AI Mode uslubida javob bergan holda ishlaysan.
Menejer savol berdi va quyida ${Math.min(calls.length, 10)} ta real qo'ng'iroq transkripti bor.

SAVOL: ${question}

QO'NG'IROQLAR:
${digest}

VAZIFA — faqat JSON qaytar (boshqa hech narsa emas). Struktura:

{
  "answer": "Markdown formatda batafsil javob. Quyida tasvirlangan QOIDALARga qat'iy amal qil.",
  "topPhrases": [
    {"phrase": "eng ko'p uchragan ibora", "count": 3}
  ],
  "perCall": [
    {
      "ref": 1,
      "clientName": "transkriptda ismi aytilgan bo'lsa (yoki null)",
      "context": "BU qo'ng'iroqda aniq NIMA bo'ldi. 2-3 jumla, aniq, raqamlar bilan.",
      "clientQuote": "mijoz iborasi so'zma-so'z (1-2 gap)",
      "managerResponse": "menejer javobi so'zma-so'z (1-2 gap)",
      "suggestedSolution": "MENEJER NIMA QILISH KERAK EDI. Amaliy 1-2 jumla. Texnika nomi: Price Reframing, GPS Texnikasi, Ha-ha ketma-ketligi va h.k.",
      "timestamp": "MM:SS — savolga aynan mos keluvchi moment (mijoz iborasi tushgan vaqt). Transkriptdagi [MM:SS] markerdan olinadi."
    }
  ]
}

"ANSWER" MAYDONI UCHUN MARKDOWN QOIDALARI (Google AI Mode uslubida):

1. Birinchi paragraf — QISQA umumiy rezyume (2-3 jumla), aniq raqamlar bilan.
2. So'ngra **bold heading** ko'rinishida bo'limlar:
   - "**Asosiy sabablar:**" yoki "**Topilgan holatlar:**" kabi
3. Har bo'limda bullet list ishlatish:
   - "- **Mavzu:** tushuntirish [1]" formatida
   - Har bulletda kamida bitta qo'ng'iroq ref ([1], [2] kabi) bo'lsin
4. Misollar uchun \`inline code\` yoki **bold** ishlat.
5. Oxirgi paragraf — xulosa yoki tavsiya (ixtiyoriy, 1-2 jumla).
6. Agar mijoz/menejer aniq iboralarni aytgan bo'lsa — "> Menejer: «..." ko'rinishida quote.
7. Ref [N] — N bu qo'ng'iroq raqami (1-${Math.min(calls.length, 10)}).

MUHIM QOIDALAR:
- Mavhum iboralar TAQIQLANGAN ("umuman", "odatda", "ko'pincha" ishlatma).
- Faqat transkriptda ko'rinadigan ma'lumotlardan foydalan.
- clientQuote va managerResponse so'zma-so'z (o'zgartirma, o'ylab chiqarma).
- context — SAVOLGA aynan nima bog'liq ekanini aniq aytib ber. Salomlashish/ringing'ni TASHLAB YUBOR.
- Agar qo'ng'iroqda savolga aloqa YO'Q bo'lsa — perCall ga QO'SHMA (bo'sh kartalar kerak emas).
- Agar savol ma'nosi tushunarsiz yoki juda umumiy bo'lsa (masalan "salom") — perCall bo'sh qoldir va answer'da "Savolga aniq javob berish uchun ko'proq kontekst kerak" deb yoz.
- suggestedSolution — HECH QACHON "—" yoki bo'sh qoldirma; har doim amaliy 1-2 jumla.
- **timestamp MAJBURIY** — transkriptdagi [MM:SS] markerdan eng yaqinini tanla (mijoz savolga oid iborani aytgan moment). Agar marker bo'lmasa "00:00" qo'y.
- O'zbek tilida javob (markdown'da).
- Faqat JSON qaytar, prefiks yoki tushuntirish qo'shma.

MISOL "answer" FORMATI:
"So'nggi haftada **4 ta qo'ng'iroqda** narx e'tirozi aniqlandi. Eng ko'p takrorlangan sabab — \`yillik to'lov\` va kurs davomiyligi bilan bog'liq.

**Asosiy sabablar:**
- **Yillik to'lov qimmat:** 3 mijoz oylik to'lov variantini so'radi, menejerlar \`0.9 mln\` chegirma taklif qildi [1] [3]
- **Boshqa kurslar bilan taqqoslash:** mijoz Alif Academy narxini eslatdi, menejer USP berishga urinmadi [2]

**Tavsiya:** Narx e'tirozi kelganda avval \`value reframe\` qilish — kursning qaytarilish muddati (ROI) ni misol bilan ko'rsatish."`;

  try {
    const ai = getAI();
    const result = await ai.models.generateContent({
      model: PRO_MODEL,
      contents: prompt,
      // 10 ta call × 3500 belgi → kontekst katta. 4K output limiti truncate qilardi
      // (JSON parse fail). 16K kengaytirildi — to'liq tahlil sig'adi.
      config: {
        temperature: 0.1,
        maxOutputTokens: 16384,
        responseMimeType: "application/json",
      },
    });
    const text = result.text || "{}";
    // safeParseJson o'zi: fence strip + repair-truncated + greedy { ... } extract
    const parsed = safeParseJson<StructuredJson>(text);
    if (!parsed) {
      console.error(
        "[ConversationSearch] JSON parse fail. len=" + text.length + " head=" + text.slice(0, 400)
      );
      return {
        answer: "Javob generatsiyada JSON noto'g'ri formatda. Qayta urinib ko'ring.",
        topPhrases: [],
        perCall: [],
      };
    }
    return {
      answer: parsed.answer || "Javob topilmadi.",
      topPhrases: Array.isArray(parsed.topPhrases)
        ? parsed.topPhrases.slice(0, 5)
        : [],
      perCall: Array.isArray(parsed.perCall) ? parsed.perCall : [],
    };
  } catch (err) {
    console.error("[ConversationSearch] AI error:", (err as Error).message?.substring(0, 300));
    return {
      answer: "Javob generatsiyada xatolik yuz berdi.",
      topPhrases: [],
      perCall: [],
    };
  }
}

export async function searchConversations(
  companyId: string,
  question: string,
  opts: {
    dateFrom?: Date;
    dateTo?: Date;
    daysWindow?: number;
    limit?: number;
  } = {}
): Promise<ConversationSearchResult> {
  const limit = opts.limit ?? 20;
  let gte = opts.dateFrom;
  let lte = opts.dateTo;
  // Fallback: dateFrom/dateTo bo'lmasa daysWindow (kunlar oxirgi davr)
  if (!gte && !lte && opts.daysWindow && opts.daysWindow > 0) {
    gte = new Date();
    gte.setDate(gte.getDate() - opts.daysWindow);
  }

  const keywords = await extractKeywords(question);
  const calls = await findCalls(companyId, keywords, gte, lte, limit);

  const structured = await generateStructured(question, calls);

  // perCall ni call indexiga qayta bog'lash
  const callList = calls.slice(0, 10);
  const perCallByRef = new Map<number, PerCallJson>();
  for (const p of structured.perCall || []) {
    if (typeof p.ref === "number") perCallByRef.set(p.ref, p);
  }

  // Faqat Gemini tahlil qilgan qo'ng'iroqlar (perCall ichida bor) qaytarilsin.
  // Shunda "salom" kabi bo'sh savollarda bo'sh kartalar ko'rinmaydi.
  const sources: ConversationSearchSource[] = callList
    .map((c, i) => {
      const ref = i + 1;
      const pc = perCallByRef.get(ref);
      if (!pc) return null;
      return {
        audioFileId: c.id,
        callDate: c.callDate?.toISOString() || null,
        managerName: c.managerName,
        clientPhone: c.phoneNumber,
        clientName: pc.clientName || null,
        context: pc.context || "",
        clientQuote: pc.clientQuote || null,
        managerResponse: pc.managerResponse || null,
        suggestedSolution: pc.suggestedSolution || "",
        timestamp: pc.timestamp || null,
        matchedRef: ref,
      };
    })
    .filter((s): s is ConversationSearchSource => s !== null);

  // Statistikalar
  const uniqueClients = new Set(
    sources.map((s) => s.clientPhone).filter((p) => p)
  ).size;
  const uniqueManagers = new Set(
    sources.map((s) => s.managerName).filter((m) => m)
  ).size;

  return {
    question,
    answer: structured.answer,
    sourceCount: calls.length,
    stats: {
      totalCalls: calls.length,
      uniqueClients,
      uniqueManagers,
      topPhrases: structured.topPhrases || [],
    },
    sources,
  };
}

function findSnippet(transcript: string, keywords: string[]): string {
  const lower = transcript.toLowerCase();
  for (const kw of keywords) {
    const idx = lower.indexOf(kw.toLowerCase());
    if (idx !== -1) {
      const start = Math.max(0, idx - 80);
      const end = Math.min(transcript.length, idx + 120);
      return (
        (start > 0 ? "..." : "") +
        transcript.slice(start, end) +
        (end < transcript.length ? "..." : "")
      );
    }
  }
  return transcript.slice(0, 200);
}

/* ──────────────────────────────────────────────────────────────────────────
 * EDIT-029 / EDIT-030 — Audio Search (telefon + tabiiy til kalit so'z)
 *
 * Bu funksiyalar AI Q&A bilan EMAS — to'g'ridan-to'g'ri DB qidiruv (tezroq).
 * `/api/search/audio` endpointi shu funksiyalardan foydalanadi.
 * ────────────────────────────────────────────────────────────────────────── */

export interface AudioSearchResult {
  audioFileId: string;
  fileName: string;
  callDate: string | null;
  duration: number | null;
  managerId: string | null;
  managerName: string | null;
  managerPhotoUrl: string | null;
  clientPhone: string | null;
  clientName: string | null;
  pipelineName: string | null;
  sourceName: string | null;
  statusName: string | null;
  isSale: boolean;
  // Tahlil natijasi (mavjud bo'lsa)
  overallScore: number | null;
  leadQuality: string | null;
  summary: string | null;
  // Qaysi field bo'yicha match bo'lgani va snippet (highlight)
  matchedFields: string[]; // ["transcription", "summary", "phone", ...]
  snippet: string | null; // Mos kelgan qism (transkriptdan yoki summarydan)
}

export interface AudioSearchResponse {
  total: number;
  offset: number;
  limit: number;
  results: AudioSearchResult[];
  // Qaysi query ishlatildi (debugging + UI uchun)
  query: {
    text: string | null;
    phone: string | null;
    phoneNormalized: string | null; // ohirgi 9 raqam
    managerId: string | null;
    dateFrom: string | null;
    dateTo: string | null;
  };
}

/**
 * Telefon raqamini normalize qilish — `+998 88 388 55 88`, `998883885588`,
 * `+99 888 558 88` kabi formatlarni bir umumiy ko'rinishga olib keladi.
 * Qaytarish: faqat raqamlar (string), va `last9` — oxirgi 9 raqam
 * (O'zbekiston mobil raqami uzunligi). Agar 9 dan kam raqam bo'lsa,
 * borini qaytaradi.
 */
export function normalizePhone(raw: string | null | undefined): {
  digits: string;
  last9: string;
} {
  if (!raw) return { digits: "", last9: "" };
  const digits = raw.replace(/\D+/g, "");
  const last9 = digits.length >= 9 ? digits.slice(-9) : digits;
  return { digits, last9 };
}

/** Stringda telefonga o'xshash raqam bormi? (auto-detect uchun) */
export function looksLikePhone(input: string): boolean {
  if (!input) return false;
  const digits = input.replace(/\D+/g, "");
  // Kamida 5 raqam, va so'zlardan tashqari + yoki raqamlardan boshlanadi
  if (digits.length < 5) return false;
  // Agar matnda harf bo'lsa va raqam soni < harf soni — bu telefon emas
  const letters = (input.match(/[a-zA-Zа-яА-ЯёЁўғҳҚқо'O']/g) || []).length;
  if (letters > 2) return false;
  return true;
}

/**
 * Telefon raqami bo'yicha barcha audiolarni topadi.
 * Oxirgi 9 raqam orqali (formatlardan qat'iy nazar) match qilinadi.
 */
async function searchByPhoneRaw(
  companyId: string,
  phoneNormalized: { digits: string; last9: string },
  filters: {
    managerId?: string;
    dateFrom?: Date;
    dateTo?: Date;
    minScore?: number; // EDIT-044
    sort?: "score-desc"; // EDIT-044
  },
  offset: number,
  limit: number
): Promise<{
  rows: AudioSearchResult[];
  total: number;
}> {
  if (!phoneNormalized.digits) {
    return { rows: [], total: 0 };
  }

  const dateFilter: { gte?: Date; lte?: Date } = {};
  if (filters.dateFrom) dateFilter.gte = filters.dateFrom;
  if (filters.dateTo) dateFilter.lte = filters.dateTo;

  // Telefon raqami `+998901234567`, `998901234567`, `(99) 88-55-88` kabi
  // turli ko'rinishlarda saqlangan bo'lishi mumkin. Eng ishonchli usul —
  // oxirgi 9 raqamga bo'yicha contains qilish (DB'da raqam to'liq saqlanmaydi
  // bo'lsa ham, telefon raqamining oxirgi 9 ta raqami unique).
  const phoneVariants = new Set<string>();
  phoneVariants.add(phoneNormalized.digits);
  if (phoneNormalized.last9) phoneVariants.add(phoneNormalized.last9);

  const where: Record<string, unknown> = {
    companyId,
    phoneNumber: { not: null },
    OR: Array.from(phoneVariants).map((v) => ({
      phoneNumber: { contains: v },
    })),
  };
  if (filters.managerId) where.managerId = filters.managerId;
  if (Object.keys(dateFilter).length > 0) where.callDate = dateFilter;
  // EDIT-044 — minScore filter (analysis.overallScore >= minScore)
  if (typeof filters.minScore === "number") {
    where.analysis = { overallScore: { gte: filters.minScore } };
  }

  // EDIT-044 — sort: score-desc bo'lsa, analysis.overallScore desc + callDate desc
  const orderBy: Record<string, unknown>[] =
    filters.sort === "score-desc"
      ? [{ analysis: { overallScore: "desc" } }, { callDate: "desc" }]
      : [{ callDate: "desc" }];

  const [total, rows] = await Promise.all([
    prisma.audioFile.count({ where: where as never }),
    prisma.audioFile.findMany({
      where: where as never,
      orderBy: orderBy as never,
      skip: offset,
      take: limit,
      select: {
        id: true,
        fileName: true,
        callDate: true,
        duration: true,
        phoneNumber: true,
        managerId: true,
        isSale: true,
        pipelineName: true,
        sourceName: true,
        statusName: true,
        transcription: true,
        manager: { select: { name: true, photoUrl: true } },
        analysis: {
          select: {
            overallScore: true,
            leadQuality: true,
            summary: true,
          },
        },
      },
    }),
  ]);

  return {
    total,
    rows: rows.map((r) => ({
      audioFileId: r.id,
      fileName: r.fileName,
      callDate: r.callDate?.toISOString() || null,
      duration: r.duration,
      managerId: r.managerId,
      managerName: r.manager?.name || null,
      managerPhotoUrl: r.manager?.photoUrl || null,
      clientPhone: r.phoneNumber,
      clientName: null,
      pipelineName: r.pipelineName,
      sourceName: r.sourceName,
      statusName: r.statusName,
      isSale: r.isSale ?? false,
      overallScore: r.analysis?.overallScore ?? null,
      leadQuality: r.analysis?.leadQuality ?? null,
      summary: r.analysis?.summary ?? null,
      matchedFields: ["phone"],
      snippet: r.transcription ? r.transcription.slice(0, 200) : null,
    })),
  };
}

/** Kalit so'z (matn) bo'yicha multi-field qidiruv. */
async function searchByTextRaw(
  companyId: string,
  text: string,
  filters: {
    managerId?: string;
    dateFrom?: Date;
    dateTo?: Date;
    minScore?: number; // EDIT-044
    sort?: "score-desc"; // EDIT-044
  },
  offset: number,
  limit: number
): Promise<{
  rows: AudioSearchResult[];
  total: number;
}> {
  const trimmed = text.trim();
  if (!trimmed) return { rows: [], total: 0 };

  const dateFilter: { gte?: Date; lte?: Date } = {};
  if (filters.dateFrom) dateFilter.gte = filters.dateFrom;
  if (filters.dateTo) dateFilter.lte = filters.dateTo;

  // Qidiriladigan field'lar:
  //   AudioFile: transcription, fileName, statusName, sourceName, pipelineName
  //   Analysis:  summary (relation)
  //   Manager:   name (relation)
  //   Client:    name, region (Client modeli orqali phoneNumber bilan)
  //
  // Mode: "insensitive" — kichik/katta harf ahamiyati yo'q.

  const baseWhere: Record<string, unknown> = { companyId };
  if (filters.managerId) baseWhere.managerId = filters.managerId;
  if (Object.keys(dateFilter).length > 0) baseWhere.callDate = dateFilter;
  // EDIT-044 — minScore filter
  if (typeof filters.minScore === "number") {
    baseWhere.analysis = { overallScore: { gte: filters.minScore } };
  }

  // 1) AudioFile o'z field'lari + Analysis.summary va Manager.name relation orqali
  const audioWhere = {
    ...baseWhere,
    OR: [
      { transcription: { contains: trimmed, mode: "insensitive" as const } },
      { fileName: { contains: trimmed, mode: "insensitive" as const } },
      { statusName: { contains: trimmed, mode: "insensitive" as const } },
      { sourceName: { contains: trimmed, mode: "insensitive" as const } },
      { pipelineName: { contains: trimmed, mode: "insensitive" as const } },
      {
        analysis: {
          summary: { contains: trimmed, mode: "insensitive" as const },
        },
      },
      {
        manager: {
          is: { name: { contains: trimmed, mode: "insensitive" as const } },
        },
      },
    ],
  };

  // 2) Client (mijoz) bo'yicha — agar Client name/region matchsa, shu
  // phoneNumber'dan kelgan audiolarni qaytaramiz.
  const clientMatches = await prisma.client.findMany({
    where: {
      companyId,
      OR: [
        { name: { contains: trimmed, mode: "insensitive" as const } },
        { region: { contains: trimmed, mode: "insensitive" as const } },
      ],
    },
    select: { phoneNumber: true, name: true, region: true },
    take: 100,
  });

  // Client telefonlarini audio'larga bog'lash uchun raw matching qilamiz.
  // Eslatma: Client.phoneNumber "998901234567" formatida saqlangan, AudioFile
  // turli formatlarda bo'lishi mumkin → oxirgi 9 raqam bo'yicha match.
  const clientPhoneSet = new Map<string, { name: string | null; region: string | null }>();
  for (const c of clientMatches) {
    const n = normalizePhone(c.phoneNumber);
    if (n.last9) clientPhoneSet.set(n.last9, { name: c.name, region: c.region });
  }

  let clientPhoneWhere: Record<string, unknown> | null = null;
  if (clientPhoneSet.size > 0) {
    clientPhoneWhere = {
      ...baseWhere,
      phoneNumber: { not: null },
      OR: Array.from(clientPhoneSet.keys()).map((p) => ({
        phoneNumber: { contains: p },
      })),
    };
  }

  // Birlashtirish: AudioFile-level OR (transcription/summary/manager/...) yoki
  // Client telefon ro'yxati orqali match.
  const finalOr: Record<string, unknown>[] = [audioWhere];
  if (clientPhoneWhere) finalOr.push(clientPhoneWhere);

  const where: Record<string, unknown> = finalOr.length === 1
    ? audioWhere
    : { OR: finalOr };

  // EDIT-044 — sort tartibi (score-desc bo'lsa, analysis.overallScore desc)
  const orderBy: Record<string, unknown>[] =
    filters.sort === "score-desc"
      ? [{ analysis: { overallScore: "desc" } }, { callDate: "desc" }]
      : [{ callDate: "desc" }];

  const [total, rows] = await Promise.all([
    prisma.audioFile.count({ where: where as never }),
    prisma.audioFile.findMany({
      where: where as never,
      orderBy: orderBy as never,
      skip: offset,
      take: limit,
      select: {
        id: true,
        fileName: true,
        callDate: true,
        duration: true,
        phoneNumber: true,
        managerId: true,
        isSale: true,
        pipelineName: true,
        sourceName: true,
        statusName: true,
        transcription: true,
        manager: { select: { name: true, photoUrl: true } },
        analysis: {
          select: {
            overallScore: true,
            leadQuality: true,
            summary: true,
          },
        },
      },
    }),
  ]);

  return {
    total,
    rows: rows.map((r) => {
      const matchedFields: string[] = [];
      const lowerQ = trimmed.toLowerCase();

      // Match qaysi field'da bo'lganini aniqlash
      if (r.transcription && r.transcription.toLowerCase().includes(lowerQ)) {
        matchedFields.push("transcription");
      }
      if (r.analysis?.summary && r.analysis.summary.toLowerCase().includes(lowerQ)) {
        matchedFields.push("summary");
      }
      if (r.manager?.name && r.manager.name.toLowerCase().includes(lowerQ)) {
        matchedFields.push("manager");
      }
      if (r.fileName && r.fileName.toLowerCase().includes(lowerQ)) {
        matchedFields.push("fileName");
      }
      if (r.pipelineName && r.pipelineName.toLowerCase().includes(lowerQ)) {
        matchedFields.push("pipeline");
      }
      if (r.sourceName && r.sourceName.toLowerCase().includes(lowerQ)) {
        matchedFields.push("source");
      }
      if (r.statusName && r.statusName.toLowerCase().includes(lowerQ)) {
        matchedFields.push("status");
      }
      // Client (mijoz) match
      let clientName: string | null = null;
      if (r.phoneNumber) {
        const phNorm = normalizePhone(r.phoneNumber);
        const c = clientPhoneSet.get(phNorm.last9);
        if (c) {
          clientName = c.name;
          if (c.name && c.name.toLowerCase().includes(lowerQ)) matchedFields.push("clientName");
          if (c.region && c.region.toLowerCase().includes(lowerQ)) matchedFields.push("region");
        }
      }

      // Snippet — eng yaqin match'dan
      let snippet: string | null = null;
      if (r.transcription) {
        snippet = findSnippet(r.transcription, [trimmed]);
      } else if (r.analysis?.summary) {
        snippet = findSnippet(r.analysis.summary, [trimmed]);
      }

      return {
        audioFileId: r.id,
        fileName: r.fileName,
        callDate: r.callDate?.toISOString() || null,
        duration: r.duration,
        managerId: r.managerId,
        managerName: r.manager?.name || null,
        managerPhotoUrl: r.manager?.photoUrl || null,
        clientPhone: r.phoneNumber,
        clientName,
        pipelineName: r.pipelineName,
        sourceName: r.sourceName,
        statusName: r.statusName,
        isSale: r.isSale ?? false,
        overallScore: r.analysis?.overallScore ?? null,
        leadQuality: r.analysis?.leadQuality ?? null,
        summary: r.analysis?.summary ?? null,
        matchedFields: matchedFields.length > 0 ? matchedFields : ["unknown"],
        snippet,
      };
    }),
  };
}

/**
 * EDIT-029 — Telefon raqami bo'yicha qidiruv. Public API (controllerda ishlatiladi).
 */
export async function searchByPhone(
  companyId: string,
  phone: string,
  opts: {
    managerId?: string;
    dateFrom?: Date;
    dateTo?: Date;
    offset?: number;
    limit?: number;
    minScore?: number; // EDIT-044
    sort?: "score-desc"; // EDIT-044
  } = {}
): Promise<AudioSearchResponse> {
  const offset = Math.max(0, opts.offset ?? 0);
  const limit = Math.max(1, Math.min(100, opts.limit ?? 20));
  const normalized = normalizePhone(phone);

  const { total, rows } = await searchByPhoneRaw(
    companyId,
    normalized,
    {
      managerId: opts.managerId,
      dateFrom: opts.dateFrom,
      dateTo: opts.dateTo,
      minScore: opts.minScore,
      sort: opts.sort,
    },
    offset,
    limit
  );

  return {
    total,
    offset,
    limit,
    results: rows,
    query: {
      text: null,
      phone,
      phoneNormalized: normalized.last9,
      managerId: opts.managerId || null,
      dateFrom: opts.dateFrom?.toISOString() || null,
      dateTo: opts.dateTo?.toISOString() || null,
    },
  };
}

/**
 * EDIT-030 — Kalit so'z bo'yicha multi-field qidiruv. Public API.
 */
export async function searchByText(
  companyId: string,
  text: string,
  opts: {
    managerId?: string;
    dateFrom?: Date;
    dateTo?: Date;
    offset?: number;
    limit?: number;
    minScore?: number; // EDIT-044
    sort?: "score-desc"; // EDIT-044
  } = {}
): Promise<AudioSearchResponse> {
  const offset = Math.max(0, opts.offset ?? 0);
  const limit = Math.max(1, Math.min(100, opts.limit ?? 20));

  const { total, rows } = await searchByTextRaw(
    companyId,
    text,
    {
      managerId: opts.managerId,
      dateFrom: opts.dateFrom,
      dateTo: opts.dateTo,
      minScore: opts.minScore,
      sort: opts.sort,
    },
    offset,
    limit
  );

  return {
    total,
    offset,
    limit,
    results: rows,
    query: {
      text,
      phone: null,
      phoneNormalized: null,
      managerId: opts.managerId || null,
      dateFrom: opts.dateFrom?.toISOString() || null,
      dateTo: opts.dateTo?.toISOString() || null,
    },
  };
}

/**
 * EDIT-044 — "Avliyo qidiruv" — faqat minScore filter bilan, matn/telefonsiz.
 * Eng yuqori score'li audiolarni qaytaradi (sort: score-desc).
 */
async function searchByMinScoreOnly(
  companyId: string,
  opts: {
    managerId?: string;
    dateFrom?: Date;
    dateTo?: Date;
    offset?: number;
    limit?: number;
    minScore: number;
    sort?: "score-desc";
  }
): Promise<AudioSearchResponse> {
  const offset = Math.max(0, opts.offset ?? 0);
  const limit = Math.max(1, Math.min(100, opts.limit ?? 20));

  const dateFilter: { gte?: Date; lte?: Date } = {};
  if (opts.dateFrom) dateFilter.gte = opts.dateFrom;
  if (opts.dateTo) dateFilter.lte = opts.dateTo;

  const where: Record<string, unknown> = {
    companyId,
    analysis: { overallScore: { gte: opts.minScore } },
  };
  if (opts.managerId) where.managerId = opts.managerId;
  if (Object.keys(dateFilter).length > 0) where.callDate = dateFilter;

  // Default: eng yuqori score birinchi (avliyo qidiruv tabiati shu)
  const orderBy: Record<string, unknown>[] = [
    { analysis: { overallScore: "desc" } },
    { callDate: "desc" },
  ];

  const [total, rows] = await Promise.all([
    prisma.audioFile.count({ where: where as never }),
    prisma.audioFile.findMany({
      where: where as never,
      orderBy: orderBy as never,
      skip: offset,
      take: limit,
      select: {
        id: true,
        fileName: true,
        callDate: true,
        duration: true,
        phoneNumber: true,
        managerId: true,
        isSale: true,
        pipelineName: true,
        sourceName: true,
        statusName: true,
        transcription: true,
        manager: { select: { name: true, photoUrl: true } },
        analysis: {
          select: {
            overallScore: true,
            leadQuality: true,
            summary: true,
          },
        },
      },
    }),
  ]);

  return {
    total,
    offset,
    limit,
    results: rows.map((r) => ({
      audioFileId: r.id,
      fileName: r.fileName,
      callDate: r.callDate?.toISOString() || null,
      duration: r.duration,
      managerId: r.managerId,
      managerName: r.manager?.name || null,
      managerPhotoUrl: r.manager?.photoUrl || null,
      clientPhone: r.phoneNumber,
      clientName: null,
      pipelineName: r.pipelineName,
      sourceName: r.sourceName,
      statusName: r.statusName,
      isSale: r.isSale ?? false,
      overallScore: r.analysis?.overallScore ?? null,
      leadQuality: r.analysis?.leadQuality ?? null,
      summary: r.analysis?.summary ?? null,
      matchedFields: ["score"],
      snippet: r.analysis?.summary
        ? r.analysis.summary.slice(0, 200)
        : r.transcription
        ? r.transcription.slice(0, 200)
        : null,
    })),
    query: {
      text: null,
      phone: null,
      phoneNormalized: null,
      managerId: opts.managerId || null,
      dateFrom: opts.dateFrom?.toISOString() || null,
      dateTo: opts.dateTo?.toISOString() || null,
    },
  };
}

/**
 * Kombinatsiya: telefon + matn + sotuvchi + sana — yoki har birini alohida.
 * Auto-detect: agar `q` telefon raqami ko'rinishida bo'lsa, `phone` sifatida
 * ishlatiladi (qo'shimcha `phone` arg berilmagan bo'lsa).
 *
 * EDIT-044 — `minScore` filter va `sort` qo'shildi:
 *  - `minScore` — faqat shu score'dan baland audiolar ("Avliyo qidiruv").
 *  - `sort` — "score-desc" (eng yaxshilarni avval) yoki default (callDate desc).
 *  - Matn/telefon ham bo'lmasa, lekin minScore bor — barcha audiolar
 *    score >= minScore filter bo'yicha qaytariladi (faqat-best mode).
 */
export async function searchAudioAdvanced(
  companyId: string,
  opts: {
    text?: string;
    phone?: string;
    managerId?: string;
    dateFrom?: Date;
    dateTo?: Date;
    offset?: number;
    limit?: number;
    minScore?: number; // EDIT-044
    sort?: "score-desc"; // EDIT-044
  }
): Promise<AudioSearchResponse> {
  // Auto-detect: agar phone bo'sh va text telefonga o'xshasa
  let text = opts.text?.trim() || "";
  let phone = opts.phone?.trim() || "";
  if (!phone && text && looksLikePhone(text)) {
    phone = text;
    text = "";
  }

  // EDIT-044 — Faqat minScore (avliyo qidiruv rejimi): matn/telefon yo'q
  if (!text && !phone && typeof opts.minScore === "number") {
    return searchByMinScoreOnly(companyId, {
      managerId: opts.managerId,
      dateFrom: opts.dateFrom,
      dateTo: opts.dateTo,
      offset: opts.offset,
      limit: opts.limit,
      minScore: opts.minScore,
      sort: opts.sort,
    });
  }

  // Faqat telefon
  if (phone && !text) {
    return searchByPhone(companyId, phone, {
      managerId: opts.managerId,
      dateFrom: opts.dateFrom,
      dateTo: opts.dateTo,
      offset: opts.offset,
      limit: opts.limit,
      minScore: opts.minScore,
      sort: opts.sort,
    });
  }

  // Faqat matn (yoki bo'sh — barcha audiolar filtri bo'yicha)
  if (text && !phone) {
    return searchByText(companyId, text, {
      managerId: opts.managerId,
      dateFrom: opts.dateFrom,
      dateTo: opts.dateTo,
      offset: opts.offset,
      limit: opts.limit,
      minScore: opts.minScore,
      sort: opts.sort,
    });
  }

  // Ikkalasi ham — intersect (faqat ikkalasi mos kelgan audiolar)
  if (text && phone) {
    // Avval telefon bo'yicha topamiz (kichikroq natija odatda),
    // keyin matn bilan filter qilamiz JS tarafida (kichik kuzatuvchi narx).
    const phoneResp = await searchByPhoneRaw(
      companyId,
      normalizePhone(phone),
      {
        managerId: opts.managerId,
        dateFrom: opts.dateFrom,
        dateTo: opts.dateTo,
        minScore: opts.minScore,
        sort: opts.sort,
      },
      0,
      // Telefon bo'yicha barcha (max 500 ta o'rtacha holatlar uchun yetadi)
      500
    );

    const lowerQ = text.toLowerCase();
    const filtered = phoneResp.rows.filter((r) => {
      const hay =
        (r.summary || "") +
        " " +
        (r.snippet || "") +
        " " +
        (r.managerName || "") +
        " " +
        (r.fileName || "") +
        " " +
        (r.pipelineName || "") +
        " " +
        (r.sourceName || "") +
        " " +
        (r.statusName || "");
      // Snippet faqat boshini saqlagan bo'lishi mumkin; transcription'da search
      // qilish uchun alohida sorov kerak. Lekin oddiy holatda kifoya.
      if (hay.toLowerCase().includes(lowerQ)) return true;
      return false;
    });

    const offset = Math.max(0, opts.offset ?? 0);
    const limit = Math.max(1, Math.min(100, opts.limit ?? 20));
    const sliced = filtered.slice(offset, offset + limit);

    return {
      total: filtered.length,
      offset,
      limit,
      results: sliced.map((r) => ({
        ...r,
        matchedFields: ["phone", ...r.matchedFields.filter((f) => f !== "phone")],
      })),
      query: {
        text,
        phone,
        phoneNormalized: normalizePhone(phone).last9,
        managerId: opts.managerId || null,
        dateFrom: opts.dateFrom?.toISOString() || null,
        dateTo: opts.dateTo?.toISOString() || null,
      },
    };
  }

  // Hech narsa berilmagan — bo'sh natija (lekin total=0 bilan struktura)
  return {
    total: 0,
    offset: opts.offset ?? 0,
    limit: opts.limit ?? 20,
    results: [],
    query: {
      text: null,
      phone: null,
      phoneNormalized: null,
      managerId: opts.managerId || null,
      dateFrom: opts.dateFrom?.toISOString() || null,
      dateTo: opts.dateTo?.toISOString() || null,
    },
  };
}
