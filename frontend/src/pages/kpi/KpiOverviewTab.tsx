// EDIT-022/023/024 — KPI ko'rsatkichlar tab (admin view).
//   - Davr selektor (current-month / previous-month / current-quarter / current-year)
//   - Yuqorida: jami stat'lar (umumiy tushum, KPI summasi, kompaniya plan progressi)
//   - Per-menejer table (revenue, tier, KPI summa, sotuv soni)
import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  DollarSign,
  TrendingUp,
  Users,
  Target,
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

const KpiOverviewTab: React.FC = () => {
  const [period, setPeriod] = useState<KpiPeriodAlias>("current-month");

  const { data, isLoading } = useQuery({
    queryKey: ["kpi-company-summary", period],
    queryFn: () => kpiService.getCompanySummary({ period }),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!data) {
    return <Card><div className="text-secondary text-sm">Ma'lumot yo'q</div></Card>;
  }

  return (
    <div className="space-y-4">
      {/* Period selector */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="text-sm text-secondary">{data.period.label}</div>
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as KpiPeriodAlias)}
          className="bg-card border border-border rounded-lg px-3 py-1.5 text-sm"
        >
          {PERIODS.map((p) => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </select>
      </div>

      {/* Top stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <StatTile
          icon={<DollarSign size={20} />}
          color="#22c55e"
          label="Jami tushum"
          value={formatUzs(data.totalRevenue, true)}
          subtext={formatUzs(data.totalRevenue)}
        />
        <StatTile
          icon={<TrendingUp size={20} />}
          color="#f59e0b"
          label="Jami KPI summasi"
          value={formatUzs(data.totalKpiAmount, true)}
          subtext={formatUzs(data.totalKpiAmount)}
        />
        <StatTile
          icon={<Users size={20} />}
          color="#06b6d4"
          label="Sotuvchilar soni"
          value={data.managers.length.toString()}
          subtext={`${data.managers.filter((m) => m.salesCount > 0).length} ta aktiv`}
        />
      </div>

      {/* Company plan progress */}
      {data.companyPlan && (
        <Card title="Kompaniya plan progressi" subtitle={`${formatDate(data.companyPlan.periodStart)} — ${formatDate(data.companyPlan.periodEnd)}`}>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Target size={16} className="text-secondary" />
                <span className="text-secondary">Maqsad:</span>
                <span className="font-semibold">{formatUzs(data.companyPlan.targetAmount)}</span>
              </div>
              <div>
                <span className="text-secondary">Sotgan:</span>{" "}
                <span className="font-semibold text-success">{formatUzs(data.companyPlan.actualAmount)}</span>
              </div>
            </div>
            <ProgressBar percent={data.companyPlan.progressPercent} />
            <div className="text-xs text-secondary">
              {data.companyPlan.progressPercent.toFixed(1)}% bajarildi · Qoldi:{" "}
              {formatUzs(Math.max(0, data.companyPlan.targetAmount - data.companyPlan.actualAmount))}
            </div>
          </div>
        </Card>
      )}

      {/* Per-manager table */}
      <Card title="Sotuvchilar bo'yicha">
        {data.managers.length === 0 ? (
          <div className="text-sm text-secondary p-4">
            Bu davrda sotuvchi yo'q.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-secondary uppercase border-b border-border">
                <tr>
                  <th className="text-left py-2 px-2">#</th>
                  <th className="text-left py-2 px-2">Sotuvchi</th>
                  <th className="text-right py-2 px-2">Sotuv</th>
                  <th className="text-right py-2 px-2">Tushum</th>
                  <th className="text-center py-2 px-2">Tier</th>
                  <th className="text-right py-2 px-2">Foiz</th>
                  <th className="text-right py-2 px-2">KPI summasi</th>
                </tr>
              </thead>
              <tbody>
                {data.managers.map((m, idx) => (
                  <tr key={m.managerId} className="border-b border-border last:border-b-0 hover:bg-card/50">
                    <td className="py-2 px-2 text-secondary">{idx + 1}</td>
                    <td className="py-2 px-2">
                      <div className="flex items-center gap-2">
                        {m.managerPhotoUrl ? (
                          <img
                            src={m.managerPhotoUrl}
                            alt={m.managerName}
                            className="w-7 h-7 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-border flex items-center justify-center text-xs">
                            {m.managerName.substring(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="font-medium">{m.managerName}</div>
                      </div>
                    </td>
                    <td className="py-2 px-2 text-right text-secondary">{m.salesCount}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatUzs(m.totalRevenue, true)}</td>
                    <td className="py-2 px-2 text-center">
                      {m.tierName ? (
                        <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-accent/10 text-accent">
                          {m.tierName}
                        </span>
                      ) : (
                        <span className="text-xs text-secondary">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-right font-mono">{m.tierPercentage}%</td>
                    <td className="py-2 px-2 text-right font-mono font-semibold" style={{ color: "#f59e0b" }}>
                      {formatUzs(m.kpiAmount, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

const StatTile: React.FC<{
  icon: React.ReactNode;
  color: string;
  label: string;
  value: string;
  subtext?: string;
}> = ({ icon, color, label, value, subtext }) => (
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

export default KpiOverviewTab;
