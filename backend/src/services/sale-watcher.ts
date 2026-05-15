import { prisma } from "../utils/prisma";
import { broadcast } from "./websocket";

const TZ = 5; // Tashkent UTC+5

const FALLBACK_VIDEOS = [
  "v1-arms-crossing-in-final.mp4",
  "v2-walk-in-confetti-final.mp4",
  "v3-open-arms-wide-final.mp4",
  "v4-cyan-thumbs-up-final.mp4",
  "v5-side-entry-golden-final.mp4",
];

// companyId → Map<managerId, todaySalesCount>
const snapshot = new Map<string, Map<string, number>>();

function todayRange() {
  const now = new Date();
  const t = new Date(now.getTime() + TZ * 3600 * 1000);
  const y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
  return {
    gte: new Date(Date.UTC(y, m - 1, d, -TZ, 0, 0)),
    lte: new Date(Date.UTC(y, m - 1, d, 24 - TZ, 59, 59, 999)),
  };
}

function fallbackVideo() {
  return `/videos/${FALLBACK_VIDEOS[Math.floor(Math.random() * FALLBACK_VIDEOS.length)]}`;
}

// Menejerning tayyor shaxsiy videosini tanlaydi (random — finalVideoUrl bor
// senariyalaridan). Bo'lmasa — generic fallback videoga qaytadi.
export async function pickPersonalVideo(managerId: string): Promise<string> {
  try {
    const personal = await prisma.managerVideo.findMany({
      where: { managerId, finalVideoUrl: { not: null } },
      select: { finalVideoUrl: true },
    });
    if (personal.length > 0) {
      const pick = personal[Math.floor(Math.random() * personal.length)];
      if (pick.finalVideoUrl) return pick.finalVideoUrl;
    }
  } catch (e) {
    console.error("[sale-watcher] pickPersonalVideo:", (e as Error).message);
  }
  return fallbackVideo();
}

async function tick() {
  try {
    const companies = await prisma.company.findMany({ select: { id: true } });
    const range = todayRange();

    for (const { id: companyId } of companies) {
      const grouped = await prisma.salesLead.groupBy({
        by: ["responsibleManagerId"],
        where: { companyId, isSale: true, closedAt: range },
        _count: { id: true },
      });

      const current = new Map<string, number>();
      for (const row of grouped) {
        if (row.responsibleManagerId) {
          current.set(row.responsibleManagerId, row._count.id);
        }
      }

      const prev = snapshot.get(companyId);

      if (prev) {
        // detect increases
        for (const [managerId, count] of current) {
          const was = prev.get(managerId) ?? 0;
          if (count > was) {
            const mgr = await prisma.manager.findUnique({
              where: { id: managerId },
              select: { name: true },
            });
            const videoUrl = await pickPersonalVideo(managerId);
            broadcast({
              type: "sale",
              companyId,
              managerId,
              managerName: mgr?.name ?? "Menejer",
              videoUrl,
            });
          }
        }

        // broadcast refresh so all TVs refetch leaderboard
        broadcast({ type: "refresh", companyId });
      }

      snapshot.set(companyId, current);
    }
  } catch (e) {
    console.error("[sale-watcher]", e);
  }
}

export function initSaleWatcher() {
  // First tick after 3s to let WS boot
  setTimeout(() => {
    tick();
    setInterval(tick, 10_000);
  }, 3000);
  console.log("[sale-watcher] started (10s interval)");
}
