/**
 * EDIT-042 — TOTP (Time-based One-Time Password) utilities — RFC 6238.
 *
 * Node.js native `crypto` modulidan foydalanadi. Tashqi paketlar
 * (speakeasy/otplib) o'rnatilmagan — bu fayl shu sababli minimal,
 * lekin Google Authenticator / Authy / 1Password bilan to'liq mos.
 *
 * Standartlar:
 *   - HMAC-SHA1 algoritmi (Google Authenticator default)
 *   - 30 soniyalik vaqt oynasi
 *   - 6 raqamli kod
 *   - 16 belgi Base32 encoded secret (80 bit entropy)
 *
 * Tekshirish paytida ±1 vaqt oynasi (jami 90 sekund) qabul qilinadi —
 * soat farqlari yoki kechikishni kechirish uchun.
 */

import crypto from "crypto";

// Base32 alphabet (RFC 4648).
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/**
 * 16-belgi Base32 encoded yangi secret generatsiya qiladi (80 bit).
 * Bu — Google Authenticator default uzunligi.
 */
export function generateSecret(): string {
  // 10 bayt = 80 bit → 16 ta Base32 belgi (kerakli 16 belgi tekisroq chiqadi).
  const bytes = crypto.randomBytes(10);
  return bytesToBase32(bytes);
}

/** Bayt → Base32 (RFC 4648, padding'siz). */
function bytesToBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

/** Base32 → Bayt. Padding belgilarini ignore qiladi. */
function base32ToBytes(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const output: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

/**
 * HOTP (RFC 4226) — 6 raqamli kod.
 * `counter` — 8-bayt big-endian buffer.
 */
function hotp(secret: Buffer, counter: number): string {
  const buf = Buffer.alloc(8);
  // 8 bayt big-endian (BigInt orqali, JS native Number 53 bit cheklovidan o'tish uchun).
  buf.writeBigUInt64BE(BigInt(counter), 0);

  const hmac = crypto.createHmac("sha1", secret).update(buf).digest();
  // Dynamic truncation — RFC 4226 §5.3.
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const otp = binCode % 1_000_000;
  return otp.toString().padStart(6, "0");
}

/**
 * TOTP (RFC 6238) — joriy vaqt asosida 6 raqam.
 * `step` — sekund (default 30); `t0` — boshlanish (default 0).
 */
export function generateTotp(
  base32Secret: string,
  options: { step?: number; t0?: number; time?: number } = {}
): string {
  const step = options.step ?? 30;
  const t0 = options.t0 ?? 0;
  const time = options.time ?? Math.floor(Date.now() / 1000);
  const counter = Math.floor((time - t0) / step);
  return hotp(base32ToBytes(base32Secret), counter);
}

/**
 * TOTP tekshirish — ±1 oyna oraliqda mos kelishi.
 * Foydalanuvchi sekin kiritishi yoki soat farqi tufayli oldingi/keyingi
 * 30 sekundlik kod ham qabul qilinadi.
 */
export function verifyTotp(
  base32Secret: string,
  token: string,
  options: { step?: number; window?: number; t0?: number; time?: number } = {}
): boolean {
  if (!token || token.length !== 6 || !/^\d+$/.test(token)) return false;

  const step = options.step ?? 30;
  const t0 = options.t0 ?? 0;
  const window = options.window ?? 1;
  const time = options.time ?? Math.floor(Date.now() / 1000);
  const counter = Math.floor((time - t0) / step);
  const secretBuf = base32ToBytes(base32Secret);

  for (let i = -window; i <= window; i++) {
    const c = counter + i;
    if (c < 0) continue;
    const expected = hotp(secretBuf, c);
    // Constant-time comparison — timing attack'ga qarshi.
    if (
      expected.length === token.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * `otpauth://totp/...` URL yaratadi — Authenticator ilovalar QR'dan
 * shu URL'ni o'qiydi va secret'ni qo'shadi.
 *
 * Misol: otpauth://totp/SalesAI:user@example.com?secret=ABC123&issuer=SalesAI
 */
export function buildOtpauthUrl(params: {
  label: string; // "user@example.com" yoki "company-name"
  secret: string;
  issuer?: string;
}): string {
  const issuer = params.issuer ?? "SalesAI";
  const label = encodeURIComponent(`${issuer}:${params.label}`);
  const qs = new URLSearchParams({
    secret: params.secret,
    issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${qs.toString()}`;
}

/**
 * 8 ta bir martalik emergency backup code generatsiya qiladi.
 * Har biri 8-10 belgi, oson o'qish uchun "XXXX-XXXX" formatda.
 */
export function generateBackupCodes(count: number = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(5).toString("hex").toUpperCase();
    // 10 belgi → "XXXXX-XXXXX"
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5, 10)}`);
  }
  return codes;
}
