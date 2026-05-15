// EDIT-022/023/024 — KPI sotuvchi (manager) view.
//
// Manager o'zining:
//   - Joriy oydagi umumiy sotgan summasi
//   - Tier nomi va foizi
//   - KPI summasi (foiz × revenue)
//   - Plan vs actual progress bar (agar plan bor bo'lsa)
//
// Davr: default current-month, lekin previous-month / current-quarter / current-year
// tanlay oladi.
import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  TrendingUp,
  Award,
  Target,
  DollarSign,
  ShoppingBag,
  Info,
} from "lucide-react";
import Card from "../../components/ui/Card";
import Skeleton from "../../components/ui/Skeleton";
import { kpiService, KpiPeriodAlias } from "../../services/kpi.service";
import { formatUzs, ProgressBar } from "./kpi-helpers";

const PERIODS: { value: KpiPeriodAlias; label: string }[] = [
  { value: "current-month", label: "Joriy oy" },
  { value: "previous-month", label: "O'tgan oy" },
  { value: "current-quarter", label: "Joriy chorak" },
  { value: "current-year", label: "Joriy yil" },
];

const KpiSalespersonView: React.FC = () => {
  const [period, setPeriod] = useState<KpiPeriodAlias>("current-month");

  const { data, isLoading, error } = useQuery({
    queryKey: ["kpi-my", period],
    queryFn: () => kpiService.getMy({ period }),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card>
        <div className="text-sm text-secondary">KPI ma'lumotlarini yuklashda xato</div>
      </Card>
    );
  }

  const kpi = data.kpi;
  const plan = data.plan;

  return (
    <div className="space-y-4">
      {/* Header + period selector */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Mening KPI'm</h1>
          <p className="text-sm text-secondary mt-1">
            {data.period.label}
          </p>
        </div>
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as KpiPeriodAlias)}
          className="bg-card border border-border rounded-lg px-3 py-1.5 text-sm"
        >
          {PERIODS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {/* KPI summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          icon={<DollarSign size={20} />}
          label="Umumiy tushum"
          value={formatUzs(kpi.totalRevenue)}
          color="#22c55e"
        />
        <StatCard
          icon={<Award size={20} />}
          label={kpi.tierName ? kpi.tierName : "Tier yo'q"}
          value={`${kpi.tierPercentage}%`}
          subtext={kpi.tierName ? "Joriy KPI foizi" : "Admin tier sozlamagan"}
          color="#3b82f6"
        />
        <StatCard
          icon={<TrendingUp size={20} />}
          label="KPI summasi"
          value={formatUzs(kpi.kpiAmount)}
          subtext={`${kpi.tierPercentage}% × umumiy tushum`}
          color="#f59e0b"
        />
        <StatCard
          icon={<ShoppingBag size={20} />}
          label="Sotuv soni"
          value={kpi.salesCount.toLocaleString("uz-UZ")}
          color="#06b6d4"
        />
      </div>

      {/* Plan progress */}
      {plan ? (
        <Card title="Plan vs Sotgan" subtitle={`${formatDate(plan.periodStart)} — ${formatDate(plan.periodEnd)}`}>
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 text-sm">
                <Target size={16} className="text-secondary" />
                <span className="text-secondary">Maqsad:</span>
                <span className="font-semibold">{formatUzs(plan.targetAmount)}</span>
              </div>
              <div className="text-sm">
                <span className="text-secondary">Sotgan:</span>{" "}
                <span className="font-semibold text-success">{formatUzs(plan.actualAmount)}</span>
              </div>
            </div>
            <ProgressBar percent={plan.progressPercent} />
            <div className="flex items-center justify-between text-xs">
              <span className="text-secondary">{plan.progressPercent.toFixed(1)}% bajarildi</span>
              <span className="text-secondary">
                Qoldi: {formatUzs(Math.max(0, plan.targetAmount - plan.actualAmount))}
              </span>
            </div>
          </div>
        </Card>
      ) : (
        <Card>
          <div className="flex items-start gap-2 text-sm text-secondary">
            <Info size={16} className="mt-0.5 flex-shrink-0" />
            <div>
              Sizga hali plan o'rnatilmagan. Admin plan o'rnatgandan keyin bu yerda
              progress bar ko'rinadi.
            </div>
          </div>
        </Card>
      )}

      {/* Bonus row — boshlang'ich + devolvash placeholder. Finans
          integratsiyasi qo'shilganda yangilanadi. */}
      <Card title="Bonus summasi" subtitle="Devolvash hisobi (boshlang'ich holatda)">
        <div className="flex items-center gap-3 text-sm text-secondary">
          <Info size={16} className="text-warning flex-shrink-0" />
          <div>
            Bonus va devolvash hisoblash — finans tizimi yoki Google Sheets bilan
            integratsiya qo'shilgandan keyin yoqiladi (TODO: EDIT-023 Sheets integratsiya).
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="bg-card border border-border rounded-lg p-3">
            <div className="text-xs text-secondary">Boshlang'ich bonus</div>
            <div className="font-mono text-lg mt-1">—</div>
          </div>
          <div className="bg-card border border-border rounded-lg p-3">
            <div className="text-xs text-secondary">Devolvash bonus</div>
            <div className="font-mono text-lg mt-1">—</div>
          </div>
        </div>
      </Card>
    </div>
  );
};

const StatCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
  subtext?: string;
  color: string;
}> = ({ icon, label, value, subtext, color }) => (
  <div className="bg-card border border-border rounded-xl p-4">
    <div className="flex items-center gap-2 text-xs text-secondary mb-2">
      <span style={{ color }}>{icon}</span>
      <span className="uppercase tracking-wide">{label}</span>
    </div>
    <div className="text-xl font-semibold" style={{ color }}>
      {value}
    </div>
    {subtext && <div className="text-xs text-secondary mt-1">{subtext}</div>}
  </div>
);

const formatDate = (iso: string): string => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
};

export default KpiSalespersonView;
