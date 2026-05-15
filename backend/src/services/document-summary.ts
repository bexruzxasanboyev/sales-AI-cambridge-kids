import { GoogleGenAI } from "@google/genai";
import { prisma } from "../utils/prisma";

let genai: GoogleGenAI | null = null;
function getAI(): GoogleGenAI {
  if (!genai) {
    genai = new GoogleGenAI({
      vertexai: true,
      project: process.env.VERTEX_PROJECT || "",
      location: process.env.VERTEX_LOCATION || "us-central1",
    });
  }
  return genai;
}

interface DocReport {
  summary: string;
  topics: string[];
  keyPoints: string[];
  applications: string[];
  conclusion: string;
}

const MODEL = "gemini-2.5-flash";

const PROMPT = `Sen kompaniya bilim manbasini chuqur tahlil qilayotgan AI'san. Yuklangan manba (kitob/maqola/video transkripti/PDF) asosida sotuv/biznes jamoasi uchun TO'LIQ HISOBOT yarat.

JSON ko'rinishida qaytar:

{
  "summary": "3-5 jumla — qisqa xulosa (manba haqida nima va nima uchun muhim)",

  "topics": ["mavzu1", "mavzu2", ...],  // 4-8 ta asosiy mavzu, qisqa nomlar

  "keyPoints": [
    "asosiy fikr 1 — to'liq jumla, nima haqida ekanini izohlab",
    "asosiy fikr 2",
    ...
  ],  // 6-10 ta — manbada ko'rsatilgan eng muhim fikrlar

  "applications": [
    "Sotuvda qo'llash 1 — aniq vaziyat: 'Mijoz qachon X aytsa, sen Y de'",
    "Sotuvda qo'llash 2",
    ...
  ],  // 5-8 ta aniq, amaliy maslahat — ushbu manbadan SOTUV jarayonida qanday foydalanish

  "conclusion": "12-20 jumla — to'liq tahliliy xulosa kitob/manba review uslubida. Manbaning umumiy qiymati, kuchli tomonlari, qaysi vaziyatda foydali, kompaniya jamoasiga qanday ta'sir qilishi mumkinligi haqida fikr."
}

Tilingiz O'zbek tili. Foydalanuvchi sotuv menejer/admin — biznes amaliyot uchun yozing.
Faqat JSON, hech qanday qo'shimcha matn yoki markdown.`;

export async function generateDocumentReport(content: string): Promise<DocReport> {
  const truncated = content.slice(0, 50000);
  const resp = await getAI().models.generateContent({
    model: MODEL,
    contents: [{ role: "user", parts: [{ text: `${PROMPT}\n\n--- MATN ---\n${truncated}` }] }],
    config: {
      responseMimeType: "application/json",
      temperature: 0.4,
    },
  });
  const text = resp.text || "{}";
  const parsed = JSON.parse(text);
  return {
    summary: String(parsed.summary || "").trim(),
    topics: Array.isArray(parsed.topics) ? parsed.topics.map(String).slice(0, 10) : [],
    keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.map(String).slice(0, 12) : [],
    applications: Array.isArray(parsed.applications) ? parsed.applications.map(String).slice(0, 10) : [],
    conclusion: String(parsed.conclusion || "").trim(),
  };
}

export async function processDocumentReport(documentId: string): Promise<void> {
  try {
    const doc = await (prisma as any).companyDocument.findUnique({
      where: { id: documentId },
      select: { id: true, content: true, filename: true },
    });
    if (!doc || !doc.content || doc.content.trim().length < 50) {
      await (prisma as any).companyDocument.update({
        where: { id: documentId },
        data: { reportStatus: "error", summary: "Matn juda qisqa" },
      });
      return;
    }
    const report = await generateDocumentReport(doc.content);
    await (prisma as any).companyDocument.update({
      where: { id: documentId },
      data: {
        summary: report.summary,
        topics: report.topics,
        keyPoints: report.keyPoints,
        applications: report.applications,
        conclusion: report.conclusion,
        reportStatus: "done",
      },
    });
    console.log(`[doc-report] ${doc.filename}: ${report.topics.length} mavzu, ${report.keyPoints.length} fikr, ${report.applications.length} qo'llash`);
  } catch (err: any) {
    console.error(`[doc-report] ${documentId} failed:`, err?.message || err);
    try {
      await (prisma as any).companyDocument.update({
        where: { id: documentId },
        data: { reportStatus: "error" },
      });
    } catch {}
  }
}
