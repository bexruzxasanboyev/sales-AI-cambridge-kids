import React from "react";
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Tooltip,
} from "recharts";

// EDIT-017 — Radar chart (O'rgimchak to'r) vizualizatsiyasi
// 7 (yoki ko'proq) etap bo'yicha menejer ballarini ko'rsatadi.

export interface RadarCategoryItem {
  /** Etap nomi (to'liq) */
  name: string;
  /** Etap qisqa nomi (label uchun) */
  shortName?: string;
  /** Hozirgi ball (0–100 % yoki weighted ball, normalize qilinadi) */
  score: number;
  /** Maksimal ball (default: 100) */
  maxScore?: number;
  /** Vazn (% sifatida, ixtiyoriy) — tooltipda ko'rsatiladi */
  weight?: number | null;
}

interface AuditRadarChartProps {
  categories: RadarCategoryItem[];
  /** Asosiy rang (overall score'ga qarab dinamik) */
  accentColor?: string;
  /** Diagramma balandligi (px). Default: 280 */
  height?: number;
  /** Compact mode — kichikroq label/padding */
  compact?: boolean;
}

const scoreToColor = (score: number): string => {
  if (score >= 80) return "#22c55e";
  if (score >= 60) return "#eab308";
  if (score >= 40) return "#f97316";
  return "#ef4444";
};

const shortLabel = (name: string): string => {
  // Ko'p ishlatiladigan etap nomlari uchun qisqa label
  const map: Record<string, string> = {
    Salomlashish: "Salom",
    "Salomlashish va suhbatni boshlash": "Salom",
    "Ehtiyojni aniqlash": "Ehtiyoj",
    "Ehtiyojni aniqlash — SOPRANO texnikasi": "Ehtiyoj",
    Taqdimot: "Taqdimot",
    "Mahsulot taqdimoti": "Taqdimot",
    "Mahsulotni tushuntirish": "Taqdimot",
    "E'tiroz bilan ishlash": "E'tiroz",
    "E'tirozlar bilan ishlash": "E'tiroz",
    "Bosim o'tkazish": "Bosim",
    "Keyingi qadam": "Keyingi",
    "Keyingi qadamga yo'naltirish": "Keyingi",
    Yakunlash: "Yakun",
    Kelishuv: "Kelishuv",
    "Aktiv tinglash": "Tinglash",
    Kayfiyati: "Kayfiyat",
    "Kontekstni eslatish": "Kontekst",
    "Oldingi to'siqni tekshirish": "To'siq",
    "Yangi sabab bilan chiqish": "Sabab",
    "Qaror holatini aniqlash": "Qaror",
    "Closing va keyingi qadamni kelishish": "Closing",
  };
  return map[name] || (name.length > 10 ? name.slice(0, 9) + "…" : name);
};

const AuditRadarChart: React.FC<AuditRadarChartProps> = ({
  categories,
  accentColor,
  height = 280,
  compact = false,
}) => {
  if (!categories || categories.length === 0) {
    return (
      <div
        className="flex items-center justify-center py-8 text-sm rounded-xl"
        style={{
          color: "var(--text-secondary)",
          backgroundColor: "rgba(156,163,175,0.05)",
          border: "1px dashed rgba(156,163,175,0.25)",
        }}
      >
        Etaplar bo'yicha ma'lumot yo'q
      </div>
    );
  }

  // Normalize: agar maxScore mavjud bo'lsa, score'ni 0–100% ga aylantiramiz
  const data = categories.map((c) => {
    const max = c.maxScore && c.maxScore > 0 ? c.maxScore : 100;
    const normScore = Math.max(0, Math.min(100, (c.score / max) * 100));
    return {
      fullName: c.name,
      name: c.shortName || shortLabel(c.name),
      score: Math.round(normScore),
      rawScore: c.score,
      maxScore: max,
      weight: c.weight ?? null,
    };
  });

  const avg = data.reduce((s, d) => s + d.score, 0) / data.length;
  const tier =
    accentColor
      ? { accent: accentColor, bg: `${accentColor}14`, border: `${accentColor}40` }
      : avg >= 80
        ? { accent: "#22c55e", bg: "rgba(34,197,94,0.08)", border: "rgba(34,197,94,0.25)" }
        : avg >= 60
          ? { accent: "#eab308", bg: "rgba(234,179,8,0.08)", border: "rgba(234,179,8,0.25)" }
          : avg >= 40
            ? { accent: "#f97316", bg: "rgba(249,115,22,0.08)", border: "rgba(249,115,22,0.25)" }
            : { accent: "#ef4444", bg: "rgba(239,68,68,0.08)", border: "rgba(239,68,68,0.25)" };

  return (
    <div
      className="rounded-xl px-2 py-2"
      style={{
        backgroundColor: tier.bg,
        border: `1px solid ${tier.border}`,
      }}
    >
      <ResponsiveContainer width="100%" height={height}>
        <RadarChart
          data={data}
          margin={
            compact
              ? { top: 8, right: 18, bottom: 8, left: 18 }
              : { top: 12, right: 28, bottom: 12, left: 28 }
          }
        >
          <PolarGrid stroke="var(--color-border)" />
          <PolarAngleAxis
            dataKey="name"
            tick={{
              fill: "var(--text-secondary)",
              fontSize: compact ? 10 : 11,
              fontWeight: 600,
            }}
          />
          <PolarRadiusAxis angle={90} domain={[0, 100]} tick={false} axisLine={false} />
          <Radar
            dataKey="score"
            stroke={tier.accent}
            fill={tier.accent}
            fillOpacity={0.3}
            strokeWidth={1.5}
            dot={{ r: 3, fill: tier.accent, stroke: tier.accent }}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const p = payload[0] as {
                payload: {
                  fullName: string;
                  score: number;
                  rawScore: number;
                  maxScore: number;
                  weight: number | null;
                };
              };
              const c = scoreToColor(p.payload.score);
              return (
                <div
                  className="px-3 py-2 rounded-lg shadow-lg"
                  style={{ backgroundColor: "rgba(0,0,0,0.9)", color: "#fff", minWidth: 160 }}
                >
                  <div style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", marginBottom: 2 }}>
                    {p.payload.fullName}
                  </div>
                  <div className="text-sm font-bold" style={{ color: c }}>
                    {p.payload.rawScore}
                    {p.payload.maxScore !== 100 ? ` / ${p.payload.maxScore}` : "%"}
                  </div>
                  {p.payload.weight != null && (
                    <div style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", marginTop: 2 }}>
                      Vazn: {p.payload.weight}%
                    </div>
                  )}
                </div>
              );
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default AuditRadarChart;
