import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  PlayCircle,
  Phone,
  Clock,
  CheckCircle,
  ArrowLeft,
  Award,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Send,
} from "lucide-react";
import toast from "react-hot-toast";
import Card from "../../components/ui/Card";
import Skeleton from "../../components/ui/Skeleton";
import { playlistsService } from "../../services/playlists.service";
import { awardsService } from "../../services/awards.service";
import { useAuth } from "../../store/authStore";

// Hafta dushanba 00:00 (UTC) — `weekStart` ko'rinishida (YYYY-MM-DD)
function getWeekStartUTC(date: Date = new Date()): Date {
  // Toshkent timezone (UTC+5) ni hisobga olamiz — backend ham shu logikadan ishlatadi
  const t = new Date(date.getTime() + 5 * 3600 * 1000);
  const dow = t.getUTCDay();
  const daysSinceMonday = (dow + 6) % 7;
  const ws = new Date(t);
  ws.setUTCDate(ws.getUTCDate() - daysSinceMonday);
  ws.setUTCHours(0, 0, 0, 0);
  // UTC midnight'ga qaytaramiz
  return new Date(ws.getTime() - 5 * 3600 * 1000);
}

function formatYMD(d: Date): string {
  // Toshkent dushanbasi (UTC+5)
  const t = new Date(d.getTime() + 5 * 3600 * 1000);
  const y = t.getUTCFullYear();
  const m = String(t.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(t.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function shiftWeek(weekStart: Date, weeks: number): Date {
  const d = new Date(weekStart);
  d.setDate(d.getDate() + weeks * 7);
  return d;
}

function formatWeekLabel(weekStart: Date): string {
  const start = new Date(weekStart.getTime() + 5 * 3600 * 1000);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  const fmt = (x: Date) => `${String(x.getUTCDate()).padStart(2, "0")}.${String(x.getUTCMonth() + 1).padStart(2, "0")}`;
  return `${fmt(start)} — ${fmt(end)}.${start.getUTCFullYear()}`;
}

const PlaylistsPage: React.FC = () => {
  const { userRole } = useAuth();
  const isAdmin = userRole === "company";
  const qc = useQueryClient();

  // ─── State ──────────────────────────────────────────────────────────
  const [mode, setMode] = useState<"weekly" | "realtime">("weekly");
  const [weekStart, setWeekStart] = useState<Date>(() => getWeekStartUTC());
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [activeRealtimeKey, setActiveRealtimeKey] = useState<string | null>(null);

  const weekStartStr = formatYMD(weekStart);

  // ─── Weekly queries ─────────────────────────────────────────────────
  const { data: weeklyData, isLoading: weeklyLoading } = useQuery({
    queryKey: ["playlists-weekly", weekStartStr],
    queryFn: () => playlistsService.getWeeklyPlaylists(weekStartStr),
    enabled: mode === "weekly",
  });

  const { data: awardsData, isLoading: awardsLoading } = useQuery({
    queryKey: ["awards-weekly", weekStartStr],
    queryFn: () => awardsService.getWeekly(weekStartStr),
    enabled: mode === "weekly",
  });

  const regenerateMut = useMutation({
    mutationFn: () => playlistsService.regenerateWeekly(weekStartStr),
    onSuccess: () => {
      toast.success("Haftalik playlist'lar qayta yaratildi");
      qc.invalidateQueries({ queryKey: ["playlists-weekly", weekStartStr] });
      qc.invalidateQueries({ queryKey: ["awards-weekly", weekStartStr] });
    },
    onError: () => toast.error("Qayta yaratishda xato"),
  });

  const announceMut = useMutation({
    mutationFn: () => awardsService.announce(weekStartStr),
    onSuccess: () => toast.success("Awards Telegram'ga yuborildi"),
    onError: () => toast.error("Telegram'ga yuborishda xato"),
  });

  // ─── Real-time queries ──────────────────────────────────────────────
  const { data: rtDefs, isLoading: rtDefsLoading } = useQuery({
    queryKey: ["playlist-definitions"],
    queryFn: () => playlistsService.getDefinitions(),
    enabled: mode === "realtime",
  });

  const { data: rtItems, isLoading: rtItemsLoading } = useQuery({
    queryKey: ["playlist-items", activeRealtimeKey],
    queryFn: () => playlistsService.getItems(activeRealtimeKey!),
    enabled: !!activeRealtimeKey && mode === "realtime",
  });

  // ─── Detail view (weekly category) ──────────────────────────────────
  const activePlaylist = useMemo(() => {
    if (!weeklyData || !activeCategory) return null;
    return weeklyData.playlists.find((p) => p.category === activeCategory) || null;
  }, [weeklyData, activeCategory]);

  // ════════════════════════════════════════════════════════════════════
  // Real-time detail view
  // ════════════════════════════════════════════════════════════════════
  if (mode === "realtime" && activeRealtimeKey) {
    const def = rtDefs?.playlists.find((p) => p.key === activeRealtimeKey);
    return (
      <div className="px-4 md:px-6 py-4 space-y-4 max-w-6xl mx-auto">
        <button
          onClick={() => setActiveRealtimeKey(null)}
          className="flex items-center gap-1 text-sm text-secondary hover:text-primary"
        >
          <ArrowLeft size={16} /> Barcha playlistlar
        </button>
        <div>
          <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>
            {def?.emoji} {def?.name}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            {def?.description}
          </p>
        </div>
        {rtItemsLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
        ) : !rtItems?.items || rtItems.items.length === 0 ? (
          <Card>
            <div className="py-12 text-center">
              <PlayCircle size={32} className="mx-auto mb-2 opacity-40" style={{ color: "var(--text-secondary)" }} />
              <p className="text-secondary">Bu playlistda qo'ng'iroqlar yo'q</p>
            </div>
          </Card>
        ) : (
          <div className="space-y-2">
            {rtItems.items.map((item) => (
              <AudioRowLink key={item.audioFileId} item={item} />
            ))}
          </div>
        )}
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════════════
  // Weekly detail view (category)
  // ════════════════════════════════════════════════════════════════════
  if (mode === "weekly" && activeCategory) {
    const def = weeklyData?.definitions.find((d) => d.category === activeCategory);
    return (
      <div className="px-4 md:px-6 py-4 space-y-4 max-w-6xl mx-auto">
        <button
          onClick={() => setActiveCategory(null)}
          className="flex items-center gap-1 text-sm text-secondary hover:text-primary"
        >
          <ArrowLeft size={16} /> Hafta playlistlari
        </button>
        <div>
          <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>
            {def?.emoji} {def?.name}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            {def?.description}
          </p>
          {activePlaylist?.rationale && (
            <p
              className="text-sm mt-2 px-3 py-2 rounded-md"
              style={{
                backgroundColor: "var(--color-card-bg)",
                color: "var(--text-primary)",
                border: "1px solid var(--color-border)",
              }}
            >
              {activePlaylist.rationale}
            </p>
          )}
        </div>

        {!activePlaylist || activePlaylist.items.length === 0 ? (
          <Card>
            <div className="py-12 text-center">
              <PlayCircle size={32} className="mx-auto mb-2 opacity-40" style={{ color: "var(--text-secondary)" }} />
              <p className="text-secondary">Bu hafta ushbu kategoriyada audio topilmadi</p>
            </div>
          </Card>
        ) : (
          <div className="space-y-2">
            {activePlaylist.items.map((item) => (
              <AudioRowLink key={item.audioFileId} item={item} />
            ))}
          </div>
        )}
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════════════
  // Main view: weekly + realtime tabs
  // ════════════════════════════════════════════════════════════════════
  return (
    <div className="px-4 md:px-6 py-4 space-y-4 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>
          Smart Playlists
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
          Hafta yutuqlari va coaching kolleksiyalari
        </p>
      </div>

      {/* Mode switcher */}
      <div className="flex gap-2 border-b" style={{ borderColor: "var(--color-border)" }}>
        <TabButton active={mode === "weekly"} onClick={() => setMode("weekly")}>
          Bu hafta
        </TabButton>
        <TabButton active={mode === "realtime"} onClick={() => setMode("realtime")}>
          Barcha vaqt
        </TabButton>
      </div>

      {mode === "weekly" ? (
        <>
          {/* Hafta picker */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setWeekStart((w) => shiftWeek(w, -1))}
                className="p-2 rounded-md hover:opacity-80"
                style={{ backgroundColor: "var(--color-card-bg)", border: "1px solid var(--color-border)" }}
                aria-label="Oldingi hafta"
              >
                <ChevronLeft size={16} />
              </button>
              <div className="px-3 py-2 rounded-md font-semibold text-sm"
                style={{ backgroundColor: "var(--color-card-bg)", color: "var(--text-primary)", border: "1px solid var(--color-border)" }}>
                {formatWeekLabel(weekStart)}
              </div>
              <button
                onClick={() => setWeekStart((w) => shiftWeek(w, 1))}
                className="p-2 rounded-md hover:opacity-80"
                style={{ backgroundColor: "var(--color-card-bg)", border: "1px solid var(--color-border)" }}
                aria-label="Keyingi hafta"
                disabled={shiftWeek(weekStart, 1).getTime() > getWeekStartUTC().getTime()}
              >
                <ChevronRight size={16} />
              </button>
              <button
                onClick={() => setWeekStart(getWeekStartUTC())}
                className="px-3 py-2 rounded-md text-xs hover:opacity-80"
                style={{ backgroundColor: "var(--color-card-bg)", color: "var(--text-secondary)", border: "1px solid var(--color-border)" }}
              >
                Bu hafta
              </button>
            </div>
            {isAdmin && (
              <div className="flex gap-2">
                <button
                  onClick={() => regenerateMut.mutate()}
                  disabled={regenerateMut.isPending}
                  className="flex items-center gap-1 px-3 py-2 rounded-md text-xs hover:opacity-80 disabled:opacity-50"
                  style={{ backgroundColor: "var(--color-card-bg)", color: "var(--text-primary)", border: "1px solid var(--color-border)" }}
                >
                  <RefreshCw size={14} className={regenerateMut.isPending ? "animate-spin" : ""} />
                  Qayta yaratish
                </button>
                <button
                  onClick={() => announceMut.mutate()}
                  disabled={announceMut.isPending || !awardsData || awardsData.awards.length === 0}
                  className="flex items-center gap-1 px-3 py-2 rounded-md text-xs hover:opacity-80 disabled:opacity-50"
                  style={{ backgroundColor: "var(--color-card-bg)", color: "var(--text-primary)", border: "1px solid var(--color-border)" }}
                  title="Telegram'ga yuborish"
                >
                  <Send size={14} />
                  Telegram
                </button>
              </div>
            )}
          </div>

          {/* Awards card */}
          {awardsLoading ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : awardsData && awardsData.awards.length > 0 ? (
            <Card>
              <div className="flex items-center gap-2 mb-3">
                <Award size={20} style={{ color: "#e6a020" }} />
                <h2 className="font-bold text-lg" style={{ color: "var(--text-primary)" }}>
                  Voice Awards — bu hafta
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {awardsData.definitions.map((def) => {
                  const a = awardsData.awards.find((x) => x.category === def.category);
                  return (
                    <div
                      key={def.category}
                      className="p-3 rounded-lg"
                      style={{
                        backgroundColor: "var(--color-bg)",
                        border: "1px solid var(--color-border)",
                      }}
                    >
                      <div className="flex items-start gap-2">
                        <span className="text-xl">{def.emoji}</span>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>
                            {def.name}
                          </div>
                          {a?.managerName ? (
                            <div className="font-semibold text-sm mt-0.5" style={{ color: "var(--text-primary)" }}>
                              {a.managerName}
                            </div>
                          ) : (
                            <div className="text-sm mt-0.5 italic" style={{ color: "var(--text-secondary)" }}>
                              G'olib aniqlanmadi
                            </div>
                          )}
                          {a?.rationale && (
                            <p className="text-xs mt-1 line-clamp-2" style={{ color: "var(--text-secondary)" }}>
                              {a.rationale}
                            </p>
                          )}
                          {a?.audio && (
                            <Link
                              to={`/audio/${a.audio.id}`}
                              className="inline-flex items-center gap-1 text-xs mt-2 hover:underline"
                              style={{ color: "var(--text-primary)" }}
                            >
                              <PlayCircle size={12} />
                              Audio'ni eshitish ({a.audio.score ?? "—"}/100)
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ) : (
            <Card>
              <div className="py-8 text-center text-sm" style={{ color: "var(--text-secondary)" }}>
                Bu hafta uchun Voice Awards yo'q. {isAdmin ? '"Qayta yaratish" tugmasini bosing.' : ""}
              </div>
            </Card>
          )}

          {/* Weekly playlists grid */}
          {weeklyLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Skeleton key={i} className="h-28 rounded-xl" />
              ))}
            </div>
          ) : weeklyData && weeklyData.definitions.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {weeklyData.definitions.map((def) => {
                const p = weeklyData.playlists.find((x) => x.category === def.category);
                const count = p?.count || 0;
                return (
                  <button
                    key={def.category}
                    onClick={() => setActiveCategory(def.category)}
                    disabled={count === 0}
                    className="text-left p-4 rounded-xl border hover:shadow-md hover:scale-[1.01] transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                    style={{
                      backgroundColor: "var(--color-card-bg)",
                      borderColor: "var(--color-border)",
                    }}
                  >
                    <div className="flex items-start gap-3">
                      <span className="text-3xl">{def.emoji}</span>
                      <div className="flex-1">
                        <h3 className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>
                          {def.name}
                        </h3>
                        <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                          {def.description}
                        </p>
                        <div className="flex items-center justify-between mt-2">
                          <span className="text-xs font-semibold" style={{ color: count > 0 ? "var(--text-primary)" : "var(--text-secondary)" }}>
                            {count > 0 ? `${count} audio` : "Audio yo'q"}
                          </span>
                          {p?.rationale && count > 0 && (
                            <span className="text-xs italic line-clamp-1 max-w-[60%]" style={{ color: "var(--text-secondary)" }} title={p.rationale}>
                              {p.rationale}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <Card>
              <div className="py-8 text-center text-sm" style={{ color: "var(--text-secondary)" }}>
                Bu hafta uchun playlist topilmadi.
              </div>
            </Card>
          )}
        </>
      ) : (
        // Real-time mode
        <>
          {rtDefsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Skeleton key={i} className="h-28 rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {rtDefs?.playlists.map((p) => (
                <button
                  key={p.key}
                  onClick={() => setActiveRealtimeKey(p.key)}
                  className="text-left p-4 rounded-xl border hover:shadow-md hover:scale-[1.01] transition-all"
                  style={{
                    backgroundColor: "var(--color-card-bg)",
                    borderColor: "var(--color-border)",
                  }}
                >
                  <div className="flex items-start gap-3">
                    <span className="text-3xl">{p.emoji}</span>
                    <div className="flex-1">
                      <h3 className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>
                        {p.name}
                      </h3>
                      <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                        {p.description}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

// ─── Sub-components ─────────────────────────────────────────────────────

interface AudioItemLike {
  audioFileId: string;
  phoneNumber: string | null;
  managerName: string | null;
  duration: number | null;
  score: number | null;
  summary: string | null;
  isSale: boolean;
  topObjection: string | null;
}

const AudioRowLink: React.FC<{ item: AudioItemLike }> = ({ item }) => (
  <Link
    to={`/audio/${item.audioFileId}`}
    className="block p-3 rounded-lg border hover:shadow-md transition-all"
    style={{ backgroundColor: "var(--color-bg)", borderColor: "var(--color-border)" }}
  >
    <div className="flex items-center justify-between flex-wrap gap-2">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <Phone size={16} style={{ color: "var(--text-secondary)" }} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>
              {item.phoneNumber || "Nomalum"}
            </span>
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              {item.managerName}
            </span>
            {item.isSale && <CheckCircle size={14} style={{ color: "#2fcc6e" }} />}
          </div>
          <p className="text-xs mt-1 line-clamp-1" style={{ color: "var(--text-secondary)" }}>
            {item.summary || "Xulosa yo'q"}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-3 flex-shrink-0">
        {item.duration && (
          <div className="flex items-center gap-1 text-xs" style={{ color: "var(--text-secondary)" }}>
            <Clock size={12} />
            {Math.floor(item.duration / 60)}:{String(item.duration % 60).padStart(2, "0")}
          </div>
        )}
        {item.score !== null && (
          <span
            className="text-sm font-bold"
            style={{
              color: item.score >= 70 ? "#2fcc6e" : item.score >= 50 ? "#e6a020" : "#e64545",
            }}
          >
            {item.score}%
          </span>
        )}
        {item.topObjection && (
          <span
            className="text-xs px-2 py-0.5 rounded-full"
            style={{ backgroundColor: "rgba(230,160,32,0.15)", color: "#e6a020" }}
          >
            {item.topObjection}
          </span>
        )}
      </div>
    </div>
  </Link>
);

const TabButton: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({
  active,
  onClick,
  children,
}) => (
  <button
    onClick={onClick}
    className="px-4 py-2 text-sm font-semibold border-b-2 transition-colors"
    style={{
      borderColor: active ? "var(--text-primary)" : "transparent",
      color: active ? "var(--text-primary)" : "var(--text-secondary)",
    }}
  >
    {children}
  </button>
);

export default PlaylistsPage;
