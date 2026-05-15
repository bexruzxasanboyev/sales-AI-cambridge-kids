/**
 * Test: Groq Whisper-large-v3 (transkripsiya) → Gemini Pro (diarization + tahrir)
 *
 * Foydalanish:
 *   npx ts-node src/test-whisper-gemini.ts <audio-file-id-yoki-fileName>
 *
 * Misol:
 *   npx ts-node src/test-whisper-gemini.ts call_325222111_998908151445.mp3
 */

import "dotenv/config";
import { writeFileSync } from "fs";
import AWS from "aws-sdk";
import { GoogleGenAI } from "@google/genai";
import { prisma } from "./utils/prisma";

const GROQ_API_KEY = process.env.GROQ_API_KEY!;
const GROQ_WHISPER_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const GEMINI_MODEL = "gemini-2.5-pro";

const s3 = new AWS.S3({
  endpoint: process.env.S3_ENDPOINT,
  accessKeyId: process.env.S3_ACCESS_KEY,
  secretAccessKey: process.env.S3_SECRET_KEY,
  region: process.env.S3_REGION || "auto",
  s3ForcePathStyle: true,
  signatureVersion: "v4",
});

interface WhisperWord {
  word: string;
  start: number;
  end: number;
}

interface WhisperSegment {
  start: number;
  end: number;
  text: string;
}

interface WhisperResponse {
  text: string;
  language: string;
  duration: number;
  segments: WhisperSegment[];
  words: WhisperWord[];
}

/** S3 dan audio yuklab olish */
async function downloadFromS3(fileUrl: string): Promise<Buffer> {
  const bucketPrefix = `${process.env.S3_ENDPOINT}/${process.env.S3_BUCKET}/`;
  const key = fileUrl.startsWith(bucketPrefix) ? fileUrl.slice(bucketPrefix.length) : fileUrl;
  const result = await s3.getObject({ Bucket: process.env.S3_BUCKET || "salesai", Key: key }).promise();
  return result.Body as Buffer;
}

/** Groq Whisper-large-v3 bilan transkripsiya */
async function transcribeWithGroqWhisper(buffer: Buffer, fileName: string): Promise<WhisperResponse> {
  console.log(`[Whisper] ${fileName} (${(buffer.length / 1024).toFixed(0)} KB) — Groq Whisper-large-v3`);

  const formData = new FormData();
  const blob = new Blob([new Uint8Array(buffer)], { type: "audio/mpeg" });
  formData.append("file", blob, fileName);
  formData.append("model", "whisper-large-v3");
  formData.append("language", "uz");
  formData.append("response_format", "verbose_json");
  formData.append("timestamp_granularities[]", "word");
  formData.append("timestamp_granularities[]", "segment");

  const start = Date.now();
  const resp = await fetch(GROQ_WHISPER_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
    body: formData,
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Groq Whisper xato: ${resp.status} — ${errText.substring(0, 200)}`);
  }

  const data = (await resp.json()) as WhisperResponse;
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`[Whisper] Tayyor: ${data.segments?.length || 0} segment, ${data.words?.length || 0} so'z, ${elapsed}s`);
  return data;
}

/** Gemini Pro bilan diarization + tahrir */
async function diarizeWithGeminiPro(whisperData: WhisperResponse, managerName: string): Promise<string> {
  const ai = new GoogleGenAI({
    vertexai: true,
    project: process.env.VERTEX_PROJECT || "",
    location: process.env.VERTEX_LOCATION || "us-central1",
  });

  // Whisper segmentlarini Gemini uchun matn ko'rinishida tayyorlash
  const segmentsText = whisperData.segments
    .map((s) => `[${s.start.toFixed(1)}s - ${s.end.toFixed(1)}s] ${s.text.trim()}`)
    .join("\n");

  const prompt = `Sen O'ZBEK tilidagi sotuv qo'ng'iroq transkripsiyalarini qayta ishlovchi mutaxassissan.

KIRISH: Pastdagi matn — Whisper-large-v3 modeli tomonidan o'zbek audio fayldan olingan transkripsiya. Whisper o'zbek tilini to'liq tushunmaydi va ko'p so'zlarni xato yozadi.

VAZIFA:
1. Whisper xatolarini tuzat — to'g'ri o'zbek tilida yoz (kontekstdan tushunib)
2. KIM gapirayotganini aniqla:
   - "Menejer" = "${managerName}" (Vision School xodimi, sotuvchi)
   - "Mijoz" = mijoz/talaba/ota-ona
3. Vaqt belgilarini saqlab qol (MM:SS formatda)
4. Hech qanday so'zni o'ylab topma — faqat audioda aytilgan narsani tuzat

WHISPER TRANSKRIPSIYASI:
${segmentsText}

JSON formatda javob ber (faqat JSON, boshqa hech narsa yozma):
{
  "segments": [
    {"speaker": "manager" | "client", "text": "to'g'ri o'zbek tilidagi matn", "timestamp": "MM:SS"}
  ]
}`;

  const start = Date.now();
  console.log(`[Gemini] ${GEMINI_MODEL} ga yuborilmoqda... (${segmentsText.length} belgi)`);

  const result = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: { temperature: 0 },
  });

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`[Gemini] Tayyor (${elapsed}s)`);

  const responseText = result.text || "";

  // JSON parse
  let segments: Array<{ speaker: string; text: string; timestamp: string }> = [];
  try {
    const cleaned = responseText.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : cleaned);
    segments = parsed.segments || [];
  } catch (e) {
    console.error("[Gemini] JSON parse xato. Xom javob:", responseText.substring(0, 500));
    throw e;
  }

  // Format
  const speakerMap: Record<string, string> = { manager: "Menejer", client: "Mijoz" };
  return segments.map((s) => `[${s.timestamp}] ${speakerMap[s.speaker] || s.speaker}: ${s.text}`).join("\n");
}

/** Audio fayl ma'lumotlarini DB dan olish */
async function getAudioFile(identifier: string) {
  const file = await prisma.audioFile.findFirst({
    where: {
      OR: [{ id: identifier }, { fileName: { contains: identifier } }],
    },
    include: { manager: { select: { name: true } } },
  });
  return file;
}

async function main() {
  const identifier = process.argv[2];
  if (!identifier) {
    console.error("Foydalanish: npx ts-node src/test-whisper-gemini.ts <audio-id-yoki-fileName>");
    process.exit(1);
  }

  const audioFile = await getAudioFile(identifier);
  if (!audioFile) {
    console.error(`Audio topilmadi: ${identifier}`);
    process.exit(1);
  }

  console.log(`\n=== AUDIO FAYL ===`);
  console.log(`ID:       ${audioFile.id}`);
  console.log(`Fayl:     ${audioFile.fileName}`);
  console.log(`Menejer:  ${audioFile.manager?.name || "—"}`);
  console.log(`Telefon:  ${audioFile.phoneNumber}`);
  console.log(`Davomiy:  ${audioFile.duration}s`);
  console.log(`Kategor:  ${audioFile.category}`);
  console.log(``);

  // 1. S3 dan yuklab ol
  console.log(`[1/3] S3 dan yuklab olinmoqda...`);
  const buffer = await downloadFromS3(audioFile.fileUrl);
  console.log(`      OK: ${(buffer.length / 1024).toFixed(0)} KB\n`);

  // 2. Groq Whisper bilan transkripsiya
  console.log(`[2/3] Groq Whisper-large-v3...`);
  const whisperData = await transcribeWithGroqWhisper(buffer, audioFile.fileName);
  writeFileSync("/tmp/test_whisper_raw.json", JSON.stringify(whisperData, null, 2));
  console.log(`      Saqlandi: /tmp/test_whisper_raw.json\n`);

  console.log(`--- WHISPER XOM TRANSKRIPSIYA ---`);
  console.log(whisperData.text.substring(0, 500));
  console.log(`...\n`);

  // 3. Gemini Pro bilan diarization + tahrir
  console.log(`[3/3] Gemini Pro — diarization + tahrir...`);
  const managerName = audioFile.manager?.name || "Menejer";
  const finalTranscription = await diarizeWithGeminiPro(whisperData, managerName);
  writeFileSync("/tmp/test_final_transcription.txt", finalTranscription);
  console.log(`      Saqlandi: /tmp/test_final_transcription.txt\n`);

  console.log(`=== YAKUNIY TRANSKRIPSIYA ===`);
  console.log(finalTranscription);
  console.log(``);
  console.log(`Tayyor!`);
}

main()
  .catch((err) => {
    console.error("\nXATO:", err?.message || err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
