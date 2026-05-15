// Lokal skript — 2026-05-04 yig'ilish videosini Yandex deferred STT bilan transkripsiya qilish
// Audio allaqachon OGG opus formatida — bufferToOgg ni o'tkazib yuboramiz
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";
import { randomUUID } from "crypto";
import AWS from "aws-sdk";

dotenv.config({ path: path.join(__dirname, ".env") });

import { submitDeferredSTT, checkOperation } from "./src/services/yandex-stt-deferred";

const YANDEX_BUCKET = process.env.YANDEX_BUCKET_STT || process.env.YANDEX_BUCKET || "sales-ai-storage";

const yandexS3 = new AWS.S3({
  endpoint: process.env.YANDEX_STORAGE_ENDPOINT || "https://storage.yandexcloud.net",
  accessKeyId: process.env.YANDEX_STORAGE_KEY_ID,
  secretAccessKey: process.env.YANDEX_STORAGE_SECRET,
  region: "ru-central1",
  s3ForcePathStyle: true,
  httpOptions: { timeout: 600_000, connectTimeout: 60_000 },
  maxRetries: 5,
});

function fmt(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

async function main() {
  const audioPath = "/tmp/salesai-stt/audio.ogg";
  const buffer = fs.readFileSync(audioPath);
  console.log(`Audio: ${(buffer.length / 1024 / 1024).toFixed(1)} MB`);

  const s3Key = `salesai-meeting-2026-05-04/${randomUUID()}.ogg`;
  console.log(`S3'ga yuklash: ${s3Key}`);
  await yandexS3.putObject({ Bucket: YANDEX_BUCKET, Key: s3Key, Body: buffer }).promise();
  const s3Uri = `https://storage.yandexcloud.net/${YANDEX_BUCKET}/${s3Key}`;
  console.log(`URI: ${s3Uri}`);

  console.log("\n=== Operation submit ===");
  const operationId = await submitDeferredSTT(s3Uri);
  console.log(`Operation ID: ${operationId}`);

  console.log("\n=== Polling (10s interval, ~60min max) ===");
  const start = Date.now();
  let words: any[] = [];
  const maxAttempts = 360;
  const intervalMs = 10_000;

  for (let i = 0; i < maxAttempts; i++) {
    await new Promise((r) => setTimeout(r, intervalMs));
    const elapsed = ((Date.now() - start) / 1000).toFixed(0);
    process.stdout.write(`\r[${elapsed}s] attempt ${i + 1}/${maxAttempts}...`);
    const res = await checkOperation(operationId);
    if (!res.done) continue;
    if (res.error) {
      console.log("");
      throw new Error(`Yandex xato: ${res.error}`);
    }
    words = res.words || [];
    console.log(`\n=== Tayyor: ${elapsed}s, ${words.length} so'z ===`);
    break;
  }

  if (!words.length) throw new Error("Bo'sh natija yoki timeout");

  // So'zlarni jumlalarga
  const lines: { text: string; start: number }[] = [];
  let cur = { start: 0, text: "" };
  for (const w of words) {
    const startSec = (w.startMs || 0) / 1000;
    if (!cur.text) cur.start = startSec;
    cur.text += (cur.text ? " " : "") + (w.word || "");
    if (w.word?.match(/[.!?]$/) || cur.text.split(" ").length > 25) {
      lines.push({ ...cur });
      cur = { start: 0, text: "" };
    }
  }
  if (cur.text) lines.push(cur);

  const text = lines.map((l) => `[${fmt(l.start)}] ${l.text}`).join("\n");
  fs.writeFileSync("/tmp/salesai-stt/transcript.txt", text);
  fs.writeFileSync("/tmp/salesai-stt/transcript.json", JSON.stringify(lines, null, 2));
  fs.writeFileSync("/tmp/salesai-stt/words.json", JSON.stringify(words, null, 2));

  console.log(`Saqlandi: ${lines.length} jumla → /tmp/salesai-stt/transcript.txt`);
  console.log(`Audio davomiyligi: ~${fmt(lines[lines.length - 1]?.start || 0)}`);

  // S3'dan tozalash
  try {
    await yandexS3.deleteObject({ Bucket: YANDEX_BUCKET, Key: s3Key }).promise();
    console.log("S3 temp fayl o'chirildi");
  } catch (e: any) {
    console.log(`S3 cleanup warning: ${e.message}`);
  }
}

main().catch((err) => {
  console.error("\nXATOLIK:", err.message);
  console.error(err.stack);
  process.exit(1);
});
