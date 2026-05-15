// EDIT-025 — Voronka: Manba bo'yicha tab
//
// "Zapravkasidan ketadigan litlar — necha yil tushyapti, necha kam" deyilgan
// savollarga javob. Har lid manbasi (Instagram, Telegram, Webinar, Zapravka...)
// uchun: kelgan lidlar soni, sotuv soni, summasi, konversiya, top potok,
// top sotuvchi, yo'qotish soni.

import React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  voronkaService,
  SourceAggregate,
} from "../../services/voronka.service";
import { SkeletonCardGrid } from "../../components/ui/Skeleton";
import {
  PieChart as PieIcon,
  TrendingUp,
  Users,
  AlertCircle,
} from "lucide-react";

interface Props {
  period?: string;
  managerId?: string;
  pipelineName?: string;
}

const scoreColor = (s: number) => {
  if (s >= 80) return "text-green-400";
  if (s >= 50) return "text-yellow-400";
  return "text-red-400";
};

const VoronkaSourceTab: React.FC<Props> = ({ period, managerId, pipelineName }) => {
  const { data, isLoading, error } = useQuery({
    queryKey: ["voronka-by-source", period, managerId, pipelineName],
    queryFn: () => voronkaService.getBySource({ period, managerId, pipelineName }),
  });

  if (isLoading) return <SkeletonCardGrid count={6} />;

  if (error) {
    return (
      <div className="flex items-center justify-center h-[40vh]">
        <div className="text-center">
          <p className="text-red-400 text-lg mb-2">Xatolik yuz berdi</p>
          <p className="text-secondary text-sm">Ma'lumotlarni yuklab bo'lmadi</p>
        </div>
      </div>
    );
  }

  const sources = data?.sources || [];

  if (sources.length === 0) {
    return (
      <div className="flex items-center justify-center h-[40vh]">
        <div className="text-center">
          <PieIcon size={48} className="text-secondary mx-auto mb-4" />
          <p className="text-white text-lg mb-2">Manbalar topilmadi</p>
          <p className="text-secondary text-sm">
            Hozircha sourceId belgilangan qo'ng'iroqlar yo'q
          </p>
        </div>
      </div>
    );
  }

  // Total stats (umumiy)
  const totalLeads = sources.reduce((s, x) => s + x.uniqueLeads, 0);
  const totalSales = sources.reduce((s, x) => s + x.sotuv, 0);
  const totalAmount = sources.reduce((s, x) => s + x.saleAmount, 0);
  const totalLost = sources.reduce((s, x) => s + x.lostCount, 0);

  return (
    <div className="space-y-6">
      {/* Umumiy ko'rsatkichlar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs text-secondary mb-1">Jami unikal lid</p>
          <p className="text-2xl font-bold text-white">{totalLeads.toLocaleString()}</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs text-secondary mb-1">Sotuv</p>
          <p className="text-2xl font-bold text-green-400">{totalSales.toLocaleString()}</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs text-secondary mb-1">Summasi (so'm)</p>
          <p className="text-2xl font-bold text-white">{totalAmount.toLocaleString()}</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs text-secondary mb-1">Yo'qotish</p>
          <p className="text-2xl font-bold text-red-400">{totalLost.toLocaleString()}</p>
        </div>
      </div>

      {/* Per-source table */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-4 text-xs text-secondary font-medium uppercase">
                  Manba
                </th>
                <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">
                  Lid
                </th>
                <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">
                  Sotuv
                </th>
                <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">
                  Konv.
                </th>
                <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">
                  Ball
                </th>
                <th className="text-right py-3 px-4 text-xs text-secondary font-medium uppercase">
                  Summa
                </th>
                <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">
                  Yo'q.
                </th>
                <th className="text-left py-3 px-4 text-xs text-secondary font-medium uppercase">
                  Top potok
                </th>
                <th className="text-left py-3 px-4 text-xs text-secondary font-medium uppercase">
                  Top sotuvchi
                </th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s: SourceAggregate) => (
                <tr
                  key={s.sourceId}
                  className="border-b border-border/50 hover:bg-primary/30 transition-colors"
                >
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center">
                        <PieIcon size={14} className="text-accent" />
                      </div>
                      <span className="text-sm text-white font-medium">
                        {s.sourceName}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center text-sm text-white">
                    <div className="flex items-center justify-center gap-1">
                      <Users size={12} className="text-secondary" />
                      {s.uniqueLeads}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center text-sm text-green-400 font-medium">
                    {s.sotuv}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <div className="flex items-center justify-center gap-1 text-sm text-white">
                      <TrendingUp size={12} className="text-secondary" />
                      {s.conversionRate}%
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className={`text-sm font-bold ${scoreColor(s.avgScore)}`}>
                      {s.avgScore}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right text-sm text-white">
                    {s.saleAmount > 0 ? s.saleAmount.toLocaleString() : "—"}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <div className="flex items-center justify-center gap-1 text-sm">
                      <AlertCircle size={12} className="text-red-400" />
                      <span className="text-red-400">{s.lostCount}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-left text-xs text-secondary">
                    {s.topPipeline || "—"}
                  </td>
                  <td className="py-3 px-4 text-left text-xs text-secondary">
                    {s.topManager || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default VoronkaSourceTab;
