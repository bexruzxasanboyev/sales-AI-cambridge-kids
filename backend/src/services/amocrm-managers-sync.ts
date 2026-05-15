// AmoCRM userlarini Manager jadvaliga sinxronlash.
// Managers UI'dan "Sinxronlash" tugmasi bosilganda chaqiriladi.

import { prisma } from "../utils/prisma";
import { makeRequest } from "./amocrm";

interface AmoUser {
  id: number;
  name: string;
  email: string;
  rights?: {
    is_active?: boolean;
    is_admin?: boolean;
    group_id?: number;
  };
}

async function fetchAllAmoUsers(companyId: string): Promise<AmoUser[]> {
  const all: AmoUser[] = [];
  let page = 1;
  while (true) {
    const resp = (await makeRequest(
      companyId,
      "get",
      `/users?page=${page}&limit=250`
    )) as { _embedded?: { users?: AmoUser[] } };
    const batch = resp?._embedded?.users || [];
    all.push(...batch);
    if (batch.length < 250) break;
    page += 1;
    if (page > 40) break; // 10k max
  }
  return all;
}

export interface SyncResult {
  fetched: number;
  used: number;
  upserted: number;
  reactivated: number;
  deactivated: number;
}

export async function syncAmoManagers(
  companyId: string,
): Promise<SyncResult> {
  const users = await fetchAllAmoUsers(companyId);

  // SalesLead'da uchragan AmoCRM user ID'lar — faqat ularni Manager qilamiz
  const usedRows = await prisma.salesLead.groupBy({
    by: ["amocrmUserId"],
    where: { companyId, amocrmUserId: { not: null } },
  });
  const usedSet = new Set(usedRows.map((u) => u.amocrmUserId).filter(Boolean));

  // Hozirgi DB managerlarini olamiz — kelgan ro'yxatda yo'q bo'lganlarni
  // deaktivatsiya qilish uchun (faqat amo_ prefix bilan)
  const existingManagers = await prisma.manager.findMany({
    where: { companyId, id: { startsWith: "amo_" } },
    select: { id: true, isActive: true },
  });
  const existingMap = new Map(existingManagers.map((m) => [m.id, m]));

  let upserted = 0;
  let reactivated = 0;
  const seenManagerIds = new Set<string>();

  for (const u of users) {
    const amoId = String(u.id);
    if (!usedSet.has(amoId)) continue;

    const managerId = `amo_${amoId}`;
    seenManagerIds.add(managerId);

    const email = u.email || `amo_${amoId}@vision.local`;
    const name = u.name || `User ${amoId}`;
    const isActive = u.rights?.is_active !== false;

    const prev = existingMap.get(managerId);
    await prisma.manager.upsert({
      where: { id: managerId },
      create: {
        id: managerId,
        name,
        email,
        companyId,
        isActive,
        role: "sotuvchi",
        canViewAll: false,
      },
      update: {
        name,
        email,
        isActive,
      },
    });

    if (!prev) upserted += 1;
    else if (!prev.isActive && isActive) reactivated += 1;
  }

  // Faol bo'lgan, lekin AmoCRM'dan kelmaganlarni deactivate qilamiz
  let deactivated = 0;
  for (const [mid, m] of existingMap) {
    if (m.isActive && !seenManagerIds.has(mid)) {
      await prisma.manager.update({
        where: { id: mid },
        data: { isActive: false },
      });
      deactivated += 1;
    }
  }

  return {
    fetched: users.length,
    used: usedSet.size,
    upserted,
    reactivated,
    deactivated,
  };
}
