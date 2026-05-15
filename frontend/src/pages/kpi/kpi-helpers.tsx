// EDIT-022/023/024 — KPI sahifasi uchun shared helper'lar.
import React from "react";

/**
 * UZS so'mda formatlash: "1,234,567 so'm".
 * Million va milliardlar uchun qisqartirilgan ko'rinish:
 *   1_500_000 → "1.5 mln so'm"
 *   200_000_000 → "200 mln so'm"
 *   1_500_000_000 → "1.5 mlrd so'm"
 */
export const formatUzs = (amount: number, shortIfLarge = false): string => {
  if (!Number.isFinite(amount)) return "—";
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  if (shortIfLarge) {
    if (abs >= 1_000_000_000) {
      return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, "")} mlrd so'm`;
    }
    if (abs >= 1_000_000) {
      return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")} mln so'm`;
    }
  }
  return `${sign}${abs.toLocaleString("uz-UZ")} so'm`;
};

/**
 * BigInt string'ni number'ga aylantirish (UI'da ishlatish uchun).
 * Backend KpiRule.minAmount/maxAmount va KpiPlan.targetAmount string sifatida
 * keladi. 10^15 dan kichik bo'lsa xavfsiz.
 */
export const bigStringToNumber = (s: string | null | undefined): number => {
  if (s === null || s === undefined || s === "") return 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Progress bar (0-100% cap, vizual rangli).
 */
export const ProgressBar: React.FC<{ percent: number; height?: number }> = ({
  percent,
  height = 10,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const color =
    clamped >= 100
      ? "#22c55e"
      : clamped >= 75
        ? "#22c55e"
        : clamped >= 50
          ? "#f59e0b"
          : clamped >= 25
            ? "#fb923c"
            : "#ef4444";
  return (
    <div
      className="w-full rounded-full overflow-hidden"
      style={{ height, backgroundColor: "var(--color-border)" }}
    >
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{
          width: `${clamped}%`,
          backgroundColor: color,
        }}
      />
    </div>
  );
};
