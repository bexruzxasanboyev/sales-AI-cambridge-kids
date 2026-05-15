// ─────────────────────────────────────────────────────────────────────────────
// EDIT-039 — Geo / Office Region controller (Mijoz viloyatiga qarab taklif).
//
// Endpointlar:
//   GET    /api/geo/regions             — kompaniyaning ofis viloyatlari listi
//   POST   /api/geo/regions             — admin: yangi ofis viloyati qo'shish
//   PUT    /api/geo/regions/:id         — admin: ofis viloyatini tahrirlash
//   DELETE /api/geo/regions/:id         — admin: soft delete
//   GET    /api/geo/leads/:leadId/suggestion — mijoz geo asosida tavsiya
//   GET    /api/geo/uzbekistan-regions  — barcha O'zbekiston viloyatlari ro'yxati
//
// Mijoz viloyati qaerdan olinadi:
//   - Birinchi: `Client.region` (audio tahlilidan AI aniqlagan)
//   - SalesLead/Lead'da region field yo'q — telefon orqali Client topiladi
//
// Eslatma: Lead/SalesLead modeliga `region` qo'shilmadi (boshqa agent
// ham ishlatishi mumkin). Faqat Client.region mavjud.
// ─────────────────────────────────────────────────────────────────────────────
import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";

// O'zbekiston viloyatlari ro'yxati (clients.controller.ts'dagi LABEL_RULES
// canonical nomlari bilan mos). Frontend dropdown uchun.
export const UZBEKISTAN_REGIONS = [
  "Toshkent",
  "Toshkent viloyati",
  "Samarqand",
  "Buxoro",
  "Navoiy",
  "Xorazm",
  "Surxondaryo",
  "Qashqadaryo",
  "Jizzax",
  "Sirdaryo",
  "Farg'ona",
  "Namangan",
  "Andijon",
  "Qoraqalpog'iston",
];

// region nomini normalize qilish — "toshkent" → "Toshkent"
const normalizeRegion = (raw: string): string => {
  const trimmed = raw.trim().toLowerCase();
  const match = UZBEKISTAN_REGIONS.find(
    (r) => r.toLowerCase() === trimmed || r.toLowerCase().startsWith(trimmed)
  );
  return match || raw.trim();
};

const requireAdmin = (req: Request, res: Response): boolean => {
  if (req.userRole !== "company") {
    error(res, "Faqat kompaniya admini ushbu amalga ruxsat etilgan", 403);
    return false;
  }
  return true;
};

// ─── GET /api/geo/uzbekistan-regions ─────────────────────────────────────────
export async function getRegionsList(_req: Request, res: Response): Promise<void> {
  success(res, UZBEKISTAN_REGIONS);
}

// ─── GET /api/geo/regions — kompaniya ofis viloyatlari ──────────────────────
export async function listOffices(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  const includeInactive =
    req.query.includeInactive === "1" || req.query.includeInactive === "true";
  const regions = await prisma.officeRegion.findMany({
    where: {
      companyId: req.companyId,
      ...(includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ sortOrder: "asc" }, { region: "asc" }],
  });
  success(res, regions);
}

// ─── POST /api/geo/regions — admin: ofis qo'shish ───────────────────────────
export async function createOffice(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (!requireAdmin(req, res)) return;

  const body = req.body as {
    region?: unknown;
    address?: unknown;
    contact?: unknown;
    offerType?: unknown;
    note?: unknown;
    sortOrder?: unknown;
    isActive?: unknown;
  };

  const region = typeof body.region === "string" ? normalizeRegion(body.region) : "";
  if (!region) {
    error(res, "region kiritilishi shart", 400);
    return;
  }

  const offerType = (() => {
    const o = body.offerType;
    if (o === "office_visit" || o === "online_only" || o === "both") return o;
    return "office_visit";
  })();

  try {
    const created = await prisma.officeRegion.create({
      data: {
        companyId: req.companyId,
        region,
        address:
          typeof body.address === "string" && body.address.trim()
            ? body.address.trim()
            : null,
        contact:
          typeof body.contact === "string" && body.contact.trim()
            ? body.contact.trim()
            : null,
        offerType,
        note:
          typeof body.note === "string" && body.note.trim()
            ? body.note.trim()
            : null,
        sortOrder: Math.max(0, Math.floor(Number(body.sortOrder) || 0)),
        isActive: body.isActive === undefined ? true : Boolean(body.isActive),
      },
    });
    success(res, created, 201);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("Unique constraint")) {
      error(res, "Bu viloyat uchun ofis allaqachon ro'yxatda", 409);
      return;
    }
    console.error("[geo.createOffice]", err);
    error(res, "Ofis qo'shishda xatolik");
  }
}

// ─── PUT /api/geo/regions/:id ────────────────────────────────────────────────
export async function updateOffice(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (!requireAdmin(req, res)) return;

  const existing = await prisma.officeRegion.findFirst({
    where: { id: req.params.id, companyId: req.companyId },
  });
  if (!existing) {
    error(res, "Ofis topilmadi", 404);
    return;
  }

  const body = req.body as {
    region?: unknown;
    address?: unknown;
    contact?: unknown;
    offerType?: unknown;
    note?: unknown;
    sortOrder?: unknown;
    isActive?: unknown;
  };

  const data: Record<string, unknown> = {};
  if (body.region !== undefined) {
    const r =
      typeof body.region === "string" ? normalizeRegion(body.region) : "";
    if (!r) {
      error(res, "region bo'sh bo'la olmaydi", 400);
      return;
    }
    data.region = r;
  }
  if (body.address !== undefined) {
    data.address =
      typeof body.address === "string" && body.address.trim()
        ? body.address.trim()
        : null;
  }
  if (body.contact !== undefined) {
    data.contact =
      typeof body.contact === "string" && body.contact.trim()
        ? body.contact.trim()
        : null;
  }
  if (body.offerType !== undefined) {
    const o = body.offerType;
    if (o === "office_visit" || o === "online_only" || o === "both") {
      data.offerType = o;
    }
  }
  if (body.note !== undefined) {
    data.note =
      typeof body.note === "string" && body.note.trim()
        ? body.note.trim()
        : null;
  }
  if (body.sortOrder !== undefined) {
    data.sortOrder = Math.max(0, Math.floor(Number(body.sortOrder) || 0));
  }
  if (body.isActive !== undefined) {
    data.isActive = Boolean(body.isActive);
  }

  try {
    const updated = await prisma.officeRegion.update({
      where: { id: req.params.id },
      data,
    });
    success(res, updated);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("Unique constraint")) {
      error(res, "Bu viloyat uchun ofis allaqachon ro'yxatda", 409);
      return;
    }
    console.error("[geo.updateOffice]", err);
    error(res, "Ofisni yangilashda xatolik");
  }
}

// ─── DELETE /api/geo/regions/:id (soft) ──────────────────────────────────────
export async function removeOffice(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }
  if (!requireAdmin(req, res)) return;

  const existing = await prisma.officeRegion.findFirst({
    where: { id: req.params.id, companyId: req.companyId },
  });
  if (!existing) {
    error(res, "Ofis topilmadi", 404);
    return;
  }
  await prisma.officeRegion.update({
    where: { id: req.params.id },
    data: { isActive: false },
  });
  success(res, { message: "Ofis arxivlandi", id: req.params.id });
}

// ─── GET /api/geo/leads/:leadId/suggestion ───────────────────────────────────
/**
 * Mijoz viloyatiga qarab onlayn/ofis taklif logikasi.
 *
 * Logika:
 *   1. SalesLead'dan contactPhone yoki AudioFile.phoneNumber → Client topiladi
 *   2. Client.region mavjud bo'lsa, OfficeRegion'da shu region qidiriladi
 *   3. Topilsa — "office_visit" tavsiya (Ofisimizga keling)
 *   4. Topilmasa — "online_only" tavsiya
 *
 * Response: {
 *   leadId, clientRegion, suggestion: "office_visit" | "online_only",
 *   matchedOffice?: { region, address, contact },
 *   message: string
 * }
 */
export async function getLeadGeoSuggestion(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }

  const leadIdRaw = req.params.leadId;
  const leadIdNum = parseInt(leadIdRaw, 10);
  if (!Number.isFinite(leadIdNum)) {
    error(res, "leadId yaroqsiz", 400);
    return;
  }

  // SalesLead'dan contactPhone olamiz (AmoCRM)
  const salesLead = await prisma.salesLead.findFirst({
    where: { companyId: req.companyId, leadId: leadIdNum },
    select: { contactPhone: true, contactName: true, leadId: true },
  });

  // AmoCRM'dan topilmasa — Bitrix Lead'dan deal'lar orqali phone'ni izlab
  // ko'ramiz (audioFile.leadId orqali)
  let phoneNumber: string | null = salesLead?.contactPhone ?? null;
  if (!phoneNumber) {
    const audio = await prisma.audioFile.findFirst({
      where: { companyId: req.companyId, leadId: leadIdNum },
      select: { phoneNumber: true },
      orderBy: { createdAt: "desc" },
    });
    phoneNumber = audio?.phoneNumber ?? null;
  }

  if (!phoneNumber) {
    success(res, {
      leadId: leadIdNum,
      clientRegion: null,
      suggestion: "online_only",
      matchedOffice: null,
      message: "Mijoz raqami topilmadi. Onlayn taklif beriladi.",
    });
    return;
  }

  // Telefon raqamini normalize qilamiz (Client.phoneNumber format: 998XXX...)
  const normalizedPhone = phoneNumber.replace(/\D+/g, "");
  const lookupPhone =
    normalizedPhone.length === 9 ? `998${normalizedPhone}` : normalizedPhone;

  const client = await prisma.client.findFirst({
    where: { companyId: req.companyId, phoneNumber: lookupPhone },
    select: { region: true, name: true, age: true, gender: true },
  });

  const clientRegion = client?.region ?? null;

  if (!clientRegion) {
    success(res, {
      leadId: leadIdNum,
      clientRegion: null,
      clientName: client?.name || salesLead?.contactName || null,
      suggestion: "online_only",
      matchedOffice: null,
      message: "Mijoz viloyati aniqlanmagan. Onlayn taklif beriladi.",
    });
    return;
  }

  // Kompaniyaning shu viloyatdagi ofisini izlaymiz
  const office = await prisma.officeRegion.findFirst({
    where: {
      companyId: req.companyId,
      region: clientRegion,
      isActive: true,
    },
  });

  if (!office) {
    success(res, {
      leadId: leadIdNum,
      clientRegion,
      clientName: client?.name || salesLead?.contactName || null,
      suggestion: "online_only",
      matchedOffice: null,
      message: `Mijoz ${clientRegion} viloyatidan, lekin ofisingiz bu viloyatda yo'q. Onlayn kurs taklif qiling.`,
    });
    return;
  }

  success(res, {
    leadId: leadIdNum,
    clientRegion,
    clientName: client?.name || salesLead?.contactName || null,
    suggestion: office.offerType,
    matchedOffice: {
      id: office.id,
      region: office.region,
      address: office.address,
      contact: office.contact,
      note: office.note,
      offerType: office.offerType,
    },
    message:
      office.offerType === "office_visit"
        ? `Mijoz ${clientRegion} viloyatidan. Ofisimizga keling: ${office.address || "manzil ko'rsatilmagan"}.`
        : office.offerType === "online_only"
          ? `Mijoz ${clientRegion} viloyatidan. Onlayn kurs taklif qiling.`
          : `Mijoz ${clientRegion} viloyatidan. Onlayn yoki ofisga taklif qilishingiz mumkin.`,
  });
}

// ─── GET /api/geo/stats — kompaniya bo'yicha viloyat taqsimoti ──────────────
/**
 * Mijozlarning viloyatlar bo'yicha taqsimoti (Client.region bo'yicha).
 * Admin uchun statistik panel.
 */
export async function getRegionStats(req: Request, res: Response): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }

  const grouped = await prisma.client.groupBy({
    by: ["region"],
    where: {
      companyId: req.companyId,
      region: { not: null },
    },
    _count: { region: true },
    orderBy: { _count: { region: "desc" } },
  });

  // Kompaniyaning ofis viloyatlari bilan birga qaytaramiz
  const offices = await prisma.officeRegion.findMany({
    where: { companyId: req.companyId, isActive: true },
    select: { region: true, offerType: true, address: true },
  });
  const officeMap = new Map(offices.map((o) => [o.region, o]));

  const stats = grouped
    .filter((g) => g.region !== null)
    .map((g) => {
      const region = g.region as string;
      const office = officeMap.get(region);
      return {
        region,
        clientCount: g._count.region,
        hasOffice: !!office,
        offerType: office?.offerType ?? "online_only",
        officeAddress: office?.address ?? null,
      };
    });

  success(res, {
    totalRegions: stats.length,
    totalClients: stats.reduce((s, r) => s + r.clientCount, 0),
    officesCount: offices.length,
    stats,
  });
}
