// EDIT-022 — Tier'lar (bosqichli foiz) admin tab.
// Misol:
//   Tier 1: 0 — 200M → 3%
//   Tier 2: 200M — 500M → 4%
//   Tier 3: 500M+ → 5%
//
// Admin CRUD: ro'yxat, qo'shish, tahrirlash, o'chirish, default'larni seed qilish.
// Bulk save: PUT /api/kpi/rules { rules: [...] }
import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Plus, Trash2, Save, Sparkles, GripVertical } from "lucide-react";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import Skeleton from "../../components/ui/Skeleton";
import { kpiService, KpiRule } from "../../services/kpi.service";
import { bigStringToNumber, formatUzs } from "./kpi-helpers";

interface TierForm {
  tierName: string;
  minAmount: number;
  maxAmount: number | null;
  percentage: number;
  sortOrder: number;
  isActive: boolean;
}

const KpiTiersTab: React.FC = () => {
  const qc = useQueryClient();
  const { data: rules, isLoading } = useQuery({
    queryKey: ["kpi-rules"],
    queryFn: () => kpiService.getRules(),
  });

  const [form, setForm] = useState<TierForm[]>([]);

  useEffect(() => {
    if (rules) {
      setForm(
        rules.map((r: KpiRule) => ({
          tierName: r.tierName,
          minAmount: bigStringToNumber(r.minAmount),
          maxAmount: r.maxAmount ? bigStringToNumber(r.maxAmount) : null,
          percentage: r.percentage,
          sortOrder: r.sortOrder,
          isActive: r.isActive,
        })),
      );
    }
  }, [rules]);

  const saveMut = useMutation({
    mutationFn: () =>
      kpiService.setRules(
        form.map((t) => ({
          tierName: t.tierName,
          minAmount: String(t.minAmount),
          maxAmount: t.maxAmount === null ? null : String(t.maxAmount),
          percentage: t.percentage,
          sortOrder: t.sortOrder,
          isActive: t.isActive,
        })),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kpi-rules"] });
      qc.invalidateQueries({ queryKey: ["kpi-company-summary"] });
      qc.invalidateQueries({ queryKey: ["kpi-my"] });
      toast.success("Tier'lar saqlandi");
    },
    onError: (err: unknown) => {
      const msg =
        // @ts-expect-error axios error
        err?.response?.data?.error || "Saqlashda xato";
      toast.error(msg);
    },
  });

  const seedMut = useMutation({
    mutationFn: () => kpiService.seedDefaultRules(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kpi-rules"] });
      toast.success("Default tier'lar yaratildi");
    },
    onError: (err: unknown) => {
      const msg =
        // @ts-expect-error axios error
        err?.response?.data?.error || "Xato";
      toast.error(msg);
    },
  });

  const addRow = () => {
    const lastMax = form.length > 0 ? form[form.length - 1].maxAmount : 0;
    setForm([
      ...form,
      {
        tierName: `Tier ${form.length + 1}`,
        minAmount: lastMax ?? 0,
        maxAmount: null,
        percentage: 5,
        sortOrder: form.length + 1,
        isActive: true,
      },
    ]);
  };

  const removeRow = (idx: number) => {
    setForm(form.filter((_, i) => i !== idx));
  };

  const updateRow = (idx: number, patch: Partial<TierForm>) => {
    setForm(form.map((t, i) => (i === idx ? { ...t, ...patch } : t)));
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const noTiers = (rules?.length ?? 0) === 0 && form.length === 0;

  return (
    <div className="space-y-4">
      {noTiers && (
        <Card>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h3 className="font-semibold">Hech qanday tier yo'q</h3>
              <p className="text-sm text-secondary mt-1">
                Default tier'larni yarating (3% / 4% / 5% bosqichli) yoki o'zingiznikini qo'shing.
              </p>
            </div>
            <Button variant="primary" loading={seedMut.isPending} onClick={() => seedMut.mutate()}>
              <Sparkles size={16} /> Default tier'larni yaratish
            </Button>
          </div>
        </Card>
      )}

      <Card
        title="Bosqichli foiz tier'lari"
        subtitle="Menejer umumiy tushirgan summasi qaysi diapazonga tushsa, shu tier foizi KPI uchun ishlatiladi"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-secondary uppercase border-b border-border">
              <tr>
                <th className="text-left py-2 px-2 w-10"></th>
                <th className="text-left py-2 px-2">Tier nomi</th>
                <th className="text-right py-2 px-2">Min summa (UZS)</th>
                <th className="text-right py-2 px-2">Max summa (UZS, bo'sh = cap yo'q)</th>
                <th className="text-right py-2 px-2">Foiz %</th>
                <th className="text-center py-2 px-2">Aktiv</th>
                <th className="text-center py-2 px-2 w-10"></th>
              </tr>
            </thead>
            <tbody>
              {form.map((t, idx) => (
                <tr key={idx} className="border-b border-border last:border-b-0">
                  <td className="py-2 px-2 text-secondary">
                    <GripVertical size={14} className="opacity-50" />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="text"
                      value={t.tierName}
                      onChange={(e) => updateRow(idx, { tierName: e.target.value })}
                      className="bg-card border border-border rounded-md px-2 py-1 text-sm w-full"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      min={0}
                      value={t.minAmount}
                      onChange={(e) => updateRow(idx, { minAmount: Number(e.target.value) || 0 })}
                      className="bg-card border border-border rounded-md px-2 py-1 text-sm w-full text-right font-mono"
                    />
                    <div className="text-[10px] text-secondary text-right mt-0.5">
                      {formatUzs(t.minAmount, true)}
                    </div>
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      min={0}
                      value={t.maxAmount ?? ""}
                      placeholder="cap yo'q"
                      onChange={(e) => {
                        const v = e.target.value;
                        updateRow(idx, { maxAmount: v === "" ? null : Number(v) || 0 });
                      }}
                      className="bg-card border border-border rounded-md px-2 py-1 text-sm w-full text-right font-mono"
                    />
                    <div className="text-[10px] text-secondary text-right mt-0.5">
                      {t.maxAmount === null ? "∞" : formatUzs(t.maxAmount, true)}
                    </div>
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.1}
                      value={t.percentage}
                      onChange={(e) => updateRow(idx, { percentage: Number(e.target.value) || 0 })}
                      className="bg-card border border-border rounded-md px-2 py-1 text-sm w-20 text-right font-mono"
                    />
                  </td>
                  <td className="py-2 px-2 text-center">
                    <input
                      type="checkbox"
                      checked={t.isActive}
                      onChange={(e) => updateRow(idx, { isActive: e.target.checked })}
                    />
                  </td>
                  <td className="py-2 px-2 text-center">
                    <button
                      onClick={() => removeRow(idx)}
                      className="text-danger hover:opacity-80"
                      title="O'chirish"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex gap-2 flex-wrap">
          <Button variant="secondary" onClick={addRow}>
            <Plus size={16} /> Yangi tier
          </Button>
          <Button variant="primary" loading={saveMut.isPending} onClick={() => saveMut.mutate()}>
            <Save size={16} /> Saqlash
          </Button>
        </div>

        <div className="mt-4 text-xs text-secondary space-y-1">
          <div>• Tier'lar overlap qilmasligi kerak (kichikning maxAmount ≤ keyingisining minAmount).</div>
          <div>• Oxirgi tier'da maxAmount bo'sh qoldirilishi mumkin (cap yo'q).</div>
          <div>• Saqlash kompaniya barcha tier'larini almashtiradi (delete + create).</div>
        </div>
      </Card>
    </div>
  );
};

export default KpiTiersTab;
