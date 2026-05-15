// EDIT-022/023/024 — KPI sahifasi (tier-based foiz + plan vs actual).
//
// Sotuvchi (manager) view:
//   - Joriy oy uchun KPI summa, tier, umumiy tushum, sotuv soni
//   - Plan progress bar (agar plan o'rnatilgan bo'lsa)
//
// Admin (company) view:
//   - Yuqorida: davr selektor (current-month/quarter/year) + jami stat'lar
//   - Per-menejer table (revenue, tier, KPI summa, sotuv soni)
//   - Sozlash tab: tier'lar va plan'larni boshqarish
//
// Permission: backend tomonda. Sotuvchi `getMyKpi` chaqiradi, admin
// `getCompanySummary` + tier'lar va plan'lar CRUD.
import React, { useState } from "react";
import { useAuth } from "../../store/authStore";
import KpiSalespersonView from "./KpiSalespersonView";
import KpiAdminView from "./KpiAdminView";

const KpiPage: React.FC = () => {
  const { userRole } = useAuth();
  const isAdmin = userRole === "company";
  const [tab, setTab] = useState<"overview" | "tiers" | "plans">("overview");

  if (!isAdmin) {
    return <KpiSalespersonView />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">KPI</h1>
          <p className="text-sm text-secondary mt-1">
            Tier-based foiz va plan vs actual
          </p>
        </div>
        <div className="flex gap-1 bg-card border border-border rounded-lg p-1">
          <TabBtn label="Ko'rsatkichlar" active={tab === "overview"} onClick={() => setTab("overview")} />
          <TabBtn label="Tier'lar" active={tab === "tiers"} onClick={() => setTab("tiers")} />
          <TabBtn label="Plan'lar" active={tab === "plans"} onClick={() => setTab("plans")} />
        </div>
      </div>
      <KpiAdminView tab={tab} />
    </div>
  );
};

const TabBtn: React.FC<{ label: string; active: boolean; onClick: () => void }> = ({
  label,
  active,
  onClick,
}) => (
  <button
    onClick={onClick}
    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
      active ? "bg-accent text-white" : "text-secondary hover:bg-border/50"
    }`}
  >
    {label}
  </button>
);

export default KpiPage;
