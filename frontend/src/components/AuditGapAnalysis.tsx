import React from "react";
import { TrendingDown, AlertTriangle, CheckCircle } from "lucide-react";

// EDIT-020 — Yo'qotish nuqtalari (Gap Analysis)
// Har etap uchun: real ball + max ball + gap (max - real)
// "Salomlashish 12/15 → 3 ball gap" formatida.
// Eng katta gap'lar qizil bilan ko'rsatiladi.

export interface GapCategoryItem {
  /** Etap nomi */
  name: string;
  /** Hozirgi ball (0–100 % score) */
  score: number;
  /** Vazn (% sifatida, weighted ball uchun) */
  weight?: number | null;
  /** Maksimal weighted ball (ixtiyoriy override). Default: weight */
  maxScore?: number;
}

interface AuditGapAnalysisProps {
  categories: GapCategoryItem[];
  /** Faqat eng yomon N ta etapni ko'rsatish (default: all) */
  topN?: number;
  /** Compact ko'rinish */
  compact?: boolean;
}

interface ComputedGap {
  name: string;
  scorePct: number; // 0–100 (real score %)
  weight: number; // 0–100 (% sifatida)
  realBall: number; // (score/100) × weight  → max'gacha
  maxBall: number; // weight (yoki override max)
  gap: number; // max - real
  gapPct: number; // gap / max × 100 (yo'qotgan ulush %)
  severity: "high" | "medium" | "low" | "none";
}

const severityFromGapPct = (gapPct: number): ComputedGap["severity"] => {
  if (gapPct >= 40) return "high";
  if (gapPct >= 20) return "medium";
  if (gapPct > 0) return "low";
  return "none";
};

const severityColor = (sev: ComputedGap["severity"]): { bg: string; bar: string; text: string; border: string } => {
  switch (sev) {
    case "high":
      return {
        bg: "rgba(239,68,68,0.10)",
        bar: "#ef4444",
        text: "#ef4444",
        border: "rgba(239,68,68,0.30)",
      };
    case "medium":
      return {
        bg: "rgba(249,115,22,0.10)",
        bar: "#f97316",
        text: "#f97316",
        border: "rgba(249,115,22,0.30)",
      };
    case "low":
      return {
        bg: "rgba(234,179,8,0.08)",
        bar: "#eab308",
        text: "#eab308",
        border: "rgba(234,179,8,0.25)",
      };
    default:
      return {
        bg: "rgba(34,197,94,0.06)",
        bar: "#22c55e",
        text: "#22c55e",
        border: "rgba(34,197,94,0.25)",
      };
  }
};

const round1 = (n: number): string => {
  if (!Number.isFinite(n)) return "0";
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
};

const AuditGapAnalysis: React.FC<AuditGapAnalysisProps> = ({
  categories,
  topN,
  compact = false,
}) => {
  if (!categories || categories.length === 0) {
    return (
      <div
        className="flex items-center justify-center py-6 text-sm rounded-xl"
        style={{
          color: "var(--text-secondary)",
          backgroundColor: "rgba(156,163,175,0.05)",
          border: "1px dashed rgba(156,163,175,0.25)",
        }}
      >
        Yo'qotish nuqtalari topilmadi
      </div>
    );
  }

  const computed: ComputedGap[] = categories.map((c) => {
    const scorePct = Math.max(0, Math.min(100, c.score || 0));
    // Vazn yo'q bo'lsa, max = 100 (oddiy foiz mode)
    const weight = c.weight && c.weight > 0 ? c.weight : 100;
    const maxBall = c.maxScore && c.maxScore > 0 ? c.maxScore : weight;
    const realBall = (scorePct / 100) * maxBall;
    const gap = Math.max(0, maxBall - realBall);
    const gapPct = maxBall > 0 ? (gap / maxBall) * 100 : 0;
    return {
      name: c.name,
      scorePct,
      weight,
      realBall,
      maxBall,
      gap,
      gapPct,
      severity: severityFromGapPct(gapPct),
    };
  });

  // Eng katta gap'lar yuqorida
  const sorted = [...computed].sort((a, b) => b.gap - a.gap);
  const visible = topN && topN > 0 ? sorted.slice(0, topN) : sorted;

  const totalMax = computed.reduce((s, c) => s + c.maxBall, 0);
  const totalReal = computed.reduce((s, c) => s + c.realBall, 0);
  const totalGap = Math.max(0, totalMax - totalReal);

  // Eng katta yo'qotish (highlighting uchun)
  const highSeverityCount = computed.filter((c) => c.severity === "high").length;

  return (
    <div className="space-y-3">
      {/* Yuqori summary */}
      <div
        className="relative rounded-xl p-3 overflow-hidden"
        style={{
          background: highSeverityCount > 0
            ? "linear-gradient(135deg, rgba(239,68,68,0.10), rgba(239,68,68,0.02))"
            : "linear-gradient(135deg, rgba(34,197,94,0.10), rgba(34,197,94,0.02))",
          border: `1px solid ${highSeverityCount > 0 ? "rgba(239,68,68,0.30)" : "rgba(34,197,94,0.25)"}`,
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {highSeverityCount > 0 ? (
              <AlertTriangle size={16} style={{ color: "#ef4444" }} />
            ) : (
              <CheckCircle size={16} style={{ color: "#22c55e" }} />
            )}
            <span
              className="text-xs font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              {highSeverityCount > 0
                ? `${highSeverityCount} ta kritik yo'qotish`
                : "Katta yo'qotish topilmadi"}
            </span>
          </div>
          <div className="flex items-baseline gap-1">
            <span
              className="text-lg font-black leading-none"
              style={{ color: highSeverityCount > 0 ? "#ef4444" : "#22c55e" }}
            >
              −{round1(totalGap)}
            </span>
            <span className="text-[10px]" style={{ color: "var(--text-secondary)" }}>
              / {round1(totalMax)} ball
            </span>
          </div>
        </div>
      </div>

      {/* Gap list */}
      <div className="space-y-2">
        {visible.map((c, i) => {
          const col = severityColor(c.severity);
          const widthPct = c.maxBall > 0 ? (c.realBall / c.maxBall) * 100 : 0;

          return (
            <div
              key={i}
              className="relative rounded-xl overflow-hidden transition-transform hover:-translate-y-0.5"
              style={{
                backgroundColor: col.bg,
                border: `1px solid ${col.border}`,
              }}
            >
              <span
                className="absolute top-0 bottom-0 left-0 w-1"
                style={{ backgroundColor: col.bar }}
              />
              <div className={`pl-3 pr-3 py-${compact ? "2" : "2.5"}`}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {c.severity === "high" && (
                      <TrendingDown size={12} style={{ color: col.text }} />
                    )}
                    <span
                      className={`${compact ? "text-xs" : "text-[13px]"} font-semibold truncate`}
                      style={{ color: "var(--text-primary)" }}
                    >
                      {c.name}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1 shrink-0">
                    <span
                      className={`${compact ? "text-xs" : "text-sm"} font-bold tabular-nums`}
                      style={{ color: "var(--text-primary)" }}
                    >
                      {round1(c.realBall)}
                    </span>
                    <span
                      className="text-[10px] tabular-nums"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      / {round1(c.maxBall)}
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div
                  className="w-full h-1.5 rounded-full overflow-hidden"
                  style={{ backgroundColor: "rgba(255,255,255,0.06)" }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: col.bar,
                    }}
                  />
                </div>

                {/* Gap info */}
                {c.gap > 0 && (
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span
                      className="text-[10px] font-semibold"
                      style={{ color: col.text }}
                    >
                      {c.severity === "high" ? "❗ " : ""}
                      −{round1(c.gap)} ball gap
                      {c.weight !== 100 && (
                        <span style={{ color: "var(--text-secondary)", fontWeight: 400 }}>
                          {" "}
                          ({Math.round(c.gapPct)}% yo'qotgan)
                        </span>
                      )}
                    </span>
                    <span
                      className="text-[10px] tabular-nums"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {Math.round(c.scorePct)}%
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default AuditGapAnalysis;
