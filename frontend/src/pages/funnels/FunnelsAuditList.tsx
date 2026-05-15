import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { GitBranch } from "lucide-react";
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Tooltip,
} from "recharts";
import Skeleton from "../../components/ui/Skeleton";
import { managersService, PipelineAuditCard } from "../../services/managers.service";
import { salesService } from "../../services/sales.service";

interface Props {
  queryParams: {
    period: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
  };
  enabled?: boolean;
}

const formatTalkTime = (seconds: number): string => {
  if (seconds < 60) return `${seconds}s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}s ${m}d`;
  return `${m}:${String(s).padStart(2, "0")}`;
};

type Tier = "gold" | "silver" | "bronze";
const TIER_STYLES: Record<Tier, { accent: string; shadow: string; radarStroke: string }> = {
  gold: {
    accent: "#d4a437",
    shadow: "0 10px 35px -10px rgba(218,165,32,0.4), 0 2px 8px rgba(0,0,0,0.15)",
    radarStroke: "#d4a437",
  },
  silver: {
    accent: "#9ca3af",
    shadow: "0 10px 35px -10px rgba(156,163,175,0.35), 0 2px 8px rgba(0,0,0,0.15)",
    radarStroke: "#9ca3af",
  },
  bronze: {
    accent: "#a45a2a",
    shadow: "0 10px 35px -10px rgba(163,92,42,0.4), 0 2px 8px rgba(0,0,0,0.15)",
    radarStroke: "#a45a2a",
  },
};

const SHORT_LABELS: Record<string, string> = {
  "Salomlashish va suhbatni boshlash": "Salom",
  Salomlashish: "Salom",
  "Ehtiyojni aniqlash — SOPRANO texnikasi": "Ehtiyoj",
  "Ehtiyojni aniqlash — SPIN texnikasi": "Ehtiyoj",
  "Ehtiyojni aniqlash": "Ehtiyoj",
  "Mahsulotni tushuntirish": "Mahsulot",
  "Mahsulot taqdimoti": "Mahsulot",
  Taqdimot: "Mahsulot",
  "E'tirozlar bilan ishlash": "E'tiroz",
  "E'tiroz bilan ishlash": "E'tiroz",
  "Bosim o'tkazish": "Bosim",
  "Keyingi qadamga yo'naltirish": "Yakun",
  Yakunlash: "Yakun",
  Kayfiyati: "Kayfiyat",
  "Aktiv tinglash": "Aktiv",
  "Kontekstni eslatish": "Kontekst",
  "Oldingi to'siqni tekshirish": "To'siq",
  "Yangi sabab bilan chiqish": "Sabab",
  "Qo'shimcha ehtiyoj aniqlash": "Qo'shEhtiyoj",
  "Qaror holatini aniqlash": "Qaror",
  "Yechim taqdim etish": "Yechim",
  "Closing va keyingi qadamni kelishish": "Closing",
};

const SALES_CYCLE_ORDER: Record<string, number> = {
  // Sotuv (1-qong'iroq)
  "Salomlashish va suhbatni boshlash": 1,
  Salomlashish: 1,
  "Ehtiyojni aniqlash — SOPRANO texnikasi": 2,
  "Ehtiyojni aniqlash — SPIN texnikasi": 2,
  "Ehtiyojni aniqlash": 2,
  "Mahsulotni tushuntirish": 3,
  "Mahsulot taqdimoti": 3,
  Taqdimot: 3,
  "E'tirozlar bilan ishlash": 4,
  "E'tiroz bilan ishlash": 4,
  "Bosim o'tkazish": 5,
  "Keyingi qadamga yo'naltirish": 6,
  Yakunlash: 6,
  Kayfiyati: 7,
  "Aktiv tinglash": 8,
  // Qayta — Kontekst → To'siq → Sabab → Qaror → Bosim(5) → Closing → Kayfiyat(7) → Aktiv(8)
  "Kontekstni eslatish": 1,
  "Oldingi to'siqni tekshirish": 2,
  "Yangi sabab bilan chiqish": 3,
  "Qo'shimcha ehtiyoj aniqlash": 3,
  "Qaror holatini aniqlash": 4,
  "Yechim taqdim etish": 5,
  "Closing va keyingi qadamni kelishish": 6,
};

const shortenLabel = (name: string): string =>
  SHORT_LABELS[name] ?? (name.length > 8 ? name.slice(0, 7) + "…" : name);

const PipelineAuditCardView: React.FC<{ p: PipelineAuditCard; tier: Tier; pipelineId: number | null }> = ({ p, tier, pipelineId }) => {
  const style = TIER_STYLES[tier];
  const navigate = useNavigate();
  const radarData = [...p.criteriaScores]
    .sort((a, b) => (SALES_CYCLE_ORDER[a.name] ?? 99) - (SALES_CYCLE_ORDER[b.name] ?? 99))
    .map((c) => ({ name: shortenLabel(c.name), fullName: c.name, score: c.score }));

  return (
    <div
      onClick={() => pipelineId != null && navigate(`/funnels/${pipelineId}`)}
      className={`relative rounded-2xl px-4 pt-4 pb-3 border overflow-visible transition-transform hover:-translate-y-0.5 ${pipelineId != null ? "cursor-pointer" : ""}`}
      style={{
        backgroundColor: "var(--color-card-bg)",
        borderColor: "var(--color-border)",
        boxShadow: style.shadow,
      }}
    >
      <div
        className="absolute top-0 left-0 right-0 h-1 rounded-t-2xl"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${style.accent} 50%, transparent 100%)`,
        }}
      />

      {/* Top row: Score | Icon | 3 stats */}
      <div className="flex items-start gap-3 mt-1">
        <div
          className="flex flex-col items-center justify-center rounded-xl px-2 py-1.5 shrink-0"
          style={{
            backgroundColor: `${style.accent}15`,
            border: `1px solid ${style.accent}40`,
            minWidth: 56,
          }}
        >
          <span className="text-3xl font-black leading-none" style={{ color: "var(--text-primary)" }}>
            {p.overallScore}
          </span>
          <span
            className="text-[9px] uppercase font-bold tracking-wider mt-0.5"
            style={{ color: style.accent }}
          >
            Score
          </span>
        </div>

        <div className="shrink-0">
          <div
            className="w-16 h-16 rounded-xl flex items-center justify-center"
            style={{
              backgroundColor: `${style.accent}15`,
              border: `2px solid ${style.accent}`,
              color: style.accent,
            }}
          >
            <GitBranch size={28} />
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-0.5">
          <div className="flex items-baseline justify-between gap-2">
            <span
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-secondary)" }}
            >
              Umumiy vaqt
            </span>
            <span
              className="text-sm font-bold whitespace-nowrap"
              style={{ color: "var(--text-primary)" }}
            >
              {formatTalkTime(p.totalTalkTime)}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-secondary)" }}
            >
              O'rtacha
            </span>
            <span
              className="text-sm font-bold whitespace-nowrap"
              style={{ color: "var(--text-primary)" }}
            >
              {formatTalkTime(p.avgTalkTime)}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-secondary)" }}
            >
              Sdelka
            </span>
            <span className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              {p.dealCount} / {p.callCount}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3 text-center pb-2" style={{ borderBottom: "1px solid var(--color-border)" }}>
        <p
          className="font-bold text-sm truncate"
          style={{ color: "var(--text-primary)" }}
          title={p.pipelineName}
        >
          {p.pipelineName}
        </p>
      </div>

      <div
        className="rounded-lg px-1 py-2 mt-2 overflow-visible"
        style={{
          backgroundColor: `${style.accent}08`,
          border: `1px solid ${style.accent}20`,
        }}
      >
        <p
          className="text-[10px] font-bold uppercase tracking-wider text-center mb-1"
          style={{ color: "var(--text-secondary)" }}
        >
          Mezonlar bo'yicha
        </p>
        <div className="h-44 overflow-visible">
          {radarData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} margin={{ top: 8, right: 18, bottom: 8, left: 18 }}>
                <PolarGrid stroke="var(--color-border)" />
                <PolarAngleAxis
                  dataKey="name"
                  tick={{ fill: "var(--text-secondary)", fontSize: 9, fontWeight: 600 }}
                />
                <PolarRadiusAxis angle={90} domain={[0, 100]} tick={false} axisLine={false} />
                <Radar
                  name={p.pipelineName}
                  dataKey="score"
                  stroke={style.radarStroke}
                  fill={style.radarStroke}
                  fillOpacity={0.35}
                  strokeWidth={1.5}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const pl = payload[0] as { payload: { fullName: string; score: number } };
                    return (
                      <div
                        className="px-2 py-1 rounded-lg text-xs font-semibold shadow-lg"
                        style={{ backgroundColor: "rgba(0,0,0,0.85)", color: "#fff" }}
                      >
                        <div style={{ fontSize: 10, color: "rgba(255,255,255,0.6)" }}>
                          {pl.payload.fullName}
                        </div>
                        <div>{pl.payload.score} ball</div>
                      </div>
                    );
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          ) : (
            <div
              className="flex items-center justify-center h-full text-xs"
              style={{ color: "var(--text-secondary)" }}
            >
              Ma'lumot yo'q
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const FunnelsAuditList: React.FC<Props> = ({ queryParams, enabled = true }) => {
  const [category, setCategory] = useState<"sotuv" | "qayta">("sotuv");

  const { data, isLoading } = useQuery({
    queryKey: ["pipelines-audit", queryParams, category],
    queryFn: () => managersService.getPipelinesAudit({ ...queryParams, category }),
    enabled,
  });

  const { data: pipelineList } = useQuery({
    queryKey: ["pipelines-list"],
    queryFn: () => salesService.getPipelines(),
  });
  const pipelineIdByName = new Map<string, number>();
  for (const pl of pipelineList || []) pipelineIdByName.set(pl.name, pl.id);

  const toggle = (
    <div
      className="inline-flex items-center h-10 p-1 rounded-xl border text-sm mb-5"
      style={{ borderColor: "var(--color-border)", backgroundColor: "var(--color-card-bg)" }}
    >
      {[
        { key: "sotuv" as const, label: "1-qong'iroq" },
        { key: "qayta" as const, label: "Qayta" },
      ].map((b) => {
        const active = category === b.key;
        return (
          <button
            key={b.key}
            onClick={() => setCategory(b.key)}
            className="px-3 py-1.5 rounded-lg text-sm font-medium transition-all"
            style={{
              backgroundColor: active ? "#22c55e" : "transparent",
              color: active ? "#ffffff" : "var(--text-secondary)",
            }}
          >
            {b.label}
          </button>
        );
      })}
    </div>
  );

  if (isLoading) {
    return (
      <div>
        {toggle}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-80 w-full" rounded="xl" />
          ))}
        </div>
      </div>
    );
  }

  const pipelines = data?.pipelines || [];

  return (
    <div className="space-y-4">
      {toggle}
      {pipelines.length === 0 ? (
        <div className="py-12 text-center text-sm" style={{ color: "var(--text-secondary)" }}>
          Bu davrda voronkalar bo'yicha audit ma'lumoti yo'q
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {pipelines.map((p, i) => {
            const n = pipelines.length;
            const tier: Tier =
              i < Math.ceil(n / 3) ? "gold" : i < Math.ceil((2 * n) / 3) ? "silver" : "bronze";
            return (
              <PipelineAuditCardView
                key={p.pipelineName}
                p={p}
                tier={tier}
                pipelineId={pipelineIdByName.get(p.pipelineName) ?? null}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

export default FunnelsAuditList;
