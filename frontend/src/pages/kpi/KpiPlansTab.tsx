// EDIT-024 — Plan'lar (summa bo'yicha reja) admin tab.
//   - Listni ko'rsatish (per-menejer va kompaniya bo'yicha)
//   - Yangi plan yaratish
//   - Tahrirlash / arxivlash
import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Plus, Trash2, Edit3, X, Save } from "lucide-react";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import Skeleton from "../../components/ui/Skeleton";
import { kpiService, KpiPlan } from "../../services/kpi.service";
import { managersService } from "../../services/managers.service";
import { bigStringToNumber, formatUzs } from "./kpi-helpers";

interface PlanForm {
  id?: string;
  managerId: string | null; // null = kompaniya
  periodType: "monthly" | "quarterly" | "yearly";
  periodStart: string; // YYYY-MM-DD
  periodEnd: string;
  targetAmount: number;
  isActive: boolean;
}

const emptyForm = (): PlanForm => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return {
    managerId: null,
    periodType: "monthly",
    periodStart: fmt(monthStart),
    periodEnd: fmt(monthEnd),
    targetAmount: 200_000_000,
    isActive: true,
  };
};

const KpiPlansTab: React.FC = () => {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<PlanForm | null>(null);

  const { data: plans, isLoading } = useQuery({
    queryKey: ["kpi-plans"],
    queryFn: () => kpiService.getPlans(),
  });

  const { data: managers } = useQuery({
    queryKey: ["managers-for-kpi"],
    queryFn: () => managersService.getAll(),
  });

  const createMut = useMutation({
    mutationFn: (input: PlanForm) =>
      kpiService.createPlan({
        managerId: input.managerId,
        periodType: input.periodType,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        targetAmount: String(input.targetAmount),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kpi-plans"] });
      qc.invalidateQueries({ queryKey: ["kpi-company-summary"] });
      qc.invalidateQueries({ queryKey: ["kpi-my"] });
      setShowForm(false);
      setEditing(null);
      toast.success("Plan yaratildi");
    },
    onError: (err: unknown) => {
      const msg =
        // @ts-expect-error axios error
        err?.response?.data?.error || "Xato";
      toast.error(msg);
    },
  });

  const updateMut = useMutation({
    mutationFn: (input: PlanForm) =>
      kpiService.updatePlan(input.id!, {
        periodType: input.periodType,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        targetAmount: String(input.targetAmount),
        isActive: input.isActive,
        managerId: input.managerId,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kpi-plans"] });
      qc.invalidateQueries({ queryKey: ["kpi-company-summary"] });
      qc.invalidateQueries({ queryKey: ["kpi-my"] });
      setShowForm(false);
      setEditing(null);
      toast.success("Plan yangilandi");
    },
    onError: (err: unknown) => {
      const msg =
        // @ts-expect-error axios error
        err?.response?.data?.error || "Xato";
      toast.error(msg);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => kpiService.deletePlan(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kpi-plans"] });
      toast.success("Plan arxivlandi");
    },
    onError: () => toast.error("Xato"),
  });

  const startCreate = () => {
    setEditing(emptyForm());
    setShowForm(true);
  };

  const startEdit = (p: KpiPlan) => {
    const fmt = (iso: string) => {
      const d = new Date(iso);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    setEditing({
      id: p.id,
      managerId: p.managerId,
      periodType: p.periodType,
      periodStart: fmt(p.periodStart),
      periodEnd: fmt(p.periodEnd),
      targetAmount: bigStringToNumber(p.targetAmount),
      isActive: p.isActive,
    });
    setShowForm(true);
  };

  if (isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }

  return (
    <div className="space-y-4">
      {!showForm && (
        <div className="flex justify-end">
          <Button variant="primary" onClick={startCreate}>
            <Plus size={16} /> Yangi plan
          </Button>
        </div>
      )}

      {showForm && editing && (
        <PlanFormCard
          form={editing}
          managers={managers || []}
          onChange={setEditing}
          onCancel={() => {
            setShowForm(false);
            setEditing(null);
          }}
          onSubmit={() => {
            if (editing.id) {
              updateMut.mutate(editing);
            } else {
              createMut.mutate(editing);
            }
          }}
          submitting={createMut.isPending || updateMut.isPending}
        />
      )}

      <Card title="Plan'lar ro'yxati">
        {(plans?.length ?? 0) === 0 ? (
          <div className="text-sm text-secondary p-4">
            Plan yo'q. Yangi plan qo'shing.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-secondary uppercase border-b border-border">
                <tr>
                  <th className="text-left py-2 px-2">Kim uchun</th>
                  <th className="text-left py-2 px-2">Davr</th>
                  <th className="text-right py-2 px-2">Maqsad</th>
                  <th className="text-center py-2 px-2">Status</th>
                  <th className="text-center py-2 px-2">Amal</th>
                </tr>
              </thead>
              <tbody>
                {(plans || []).map((p) => (
                  <PlanRow
                    key={p.id}
                    plan={p}
                    onEdit={() => startEdit(p)}
                    onDelete={() => {
                      if (confirm("Plan arxivlanadi. Davom etamizmi?")) {
                        deleteMut.mutate(p.id);
                      }
                    }}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

const PlanRow: React.FC<{
  plan: KpiPlan;
  onEdit: () => void;
  onDelete: () => void;
}> = ({ plan, onEdit, onDelete }) => {
  const target = bigStringToNumber(plan.targetAmount);
  const labelMap = { monthly: "Oylik", quarterly: "Choraklik", yearly: "Yillik" } as const;
  return (
    <tr className="border-b border-border last:border-b-0">
      <td className="py-2 px-2">
        {plan.manager ? (
          <div className="flex items-center gap-2">
            {plan.manager.photoUrl ? (
              <img src={plan.manager.photoUrl} alt={plan.manager.name} className="w-6 h-6 rounded-full" />
            ) : (
              <div className="w-6 h-6 rounded-full bg-border flex items-center justify-center text-xs">
                {plan.manager.name.substring(0, 1)}
              </div>
            )}
            <span>{plan.manager.name}</span>
          </div>
        ) : (
          <span className="text-xs px-2 py-0.5 rounded-md bg-accent/10 text-accent font-medium">
            Kompaniya bo'yicha
          </span>
        )}
      </td>
      <td className="py-2 px-2">
        <div>{labelMap[plan.periodType]}</div>
        <div className="text-[10px] text-secondary">
          {formatDate(plan.periodStart)} — {formatDate(plan.periodEnd)}
        </div>
      </td>
      <td className="py-2 px-2 text-right font-mono">{formatUzs(target, true)}</td>
      <td className="py-2 px-2 text-center">
        {plan.isActive ? (
          <span className="text-xs px-2 py-0.5 rounded-md bg-success/10 text-success">Aktiv</span>
        ) : (
          <span className="text-xs px-2 py-0.5 rounded-md bg-secondary/10 text-secondary">Arxiv</span>
        )}
      </td>
      <td className="py-2 px-2 text-center">
        <div className="inline-flex gap-1">
          <button
            onClick={onEdit}
            className="p-1 hover:bg-border rounded-md"
            title="Tahrirlash"
          >
            <Edit3 size={14} />
          </button>
          {plan.isActive && (
            <button
              onClick={onDelete}
              className="p-1 hover:bg-danger/10 text-danger rounded-md"
              title="Arxivlash"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
};

const PlanFormCard: React.FC<{
  form: PlanForm;
  managers: Array<{ id: string; name: string }>;
  onChange: (f: PlanForm) => void;
  onCancel: () => void;
  onSubmit: () => void;
  submitting: boolean;
}> = ({ form, managers, onChange, onCancel, onSubmit, submitting }) => {
  return (
    <Card title={form.id ? "Plan tahrirlash" : "Yangi plan"}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Field label="Kim uchun">
          <select
            value={form.managerId ?? "__company"}
            onChange={(e) =>
              onChange({ ...form, managerId: e.target.value === "__company" ? null : e.target.value })
            }
            className="bg-card border border-border rounded-md px-2 py-1.5 text-sm w-full"
          >
            <option value="__company">Kompaniya bo'yicha</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Davr turi">
          <select
            value={form.periodType}
            onChange={(e) =>
              onChange({ ...form, periodType: e.target.value as PlanForm["periodType"] })
            }
            className="bg-card border border-border rounded-md px-2 py-1.5 text-sm w-full"
          >
            <option value="monthly">Oylik</option>
            <option value="quarterly">Choraklik</option>
            <option value="yearly">Yillik</option>
          </select>
        </Field>

        <Field label="Boshlanish sanasi">
          <input
            type="date"
            value={form.periodStart}
            onChange={(e) => onChange({ ...form, periodStart: e.target.value })}
            className="bg-card border border-border rounded-md px-2 py-1.5 text-sm w-full"
          />
        </Field>

        <Field label="Tugash sanasi">
          <input
            type="date"
            value={form.periodEnd}
            onChange={(e) => onChange({ ...form, periodEnd: e.target.value })}
            className="bg-card border border-border rounded-md px-2 py-1.5 text-sm w-full"
          />
        </Field>

        <Field label="Maqsad summa (UZS)">
          <input
            type="number"
            min={0}
            value={form.targetAmount}
            onChange={(e) => onChange({ ...form, targetAmount: Number(e.target.value) || 0 })}
            className="bg-card border border-border rounded-md px-2 py-1.5 text-sm w-full text-right font-mono"
          />
          <div className="text-xs text-secondary mt-1">{formatUzs(form.targetAmount, true)}</div>
        </Field>

        {form.id && (
          <Field label="Status">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => onChange({ ...form, isActive: e.target.checked })}
              />
              <span className="text-sm">{form.isActive ? "Aktiv" : "Arxiv"}</span>
            </label>
          </Field>
        )}
      </div>

      <div className="mt-4 flex gap-2">
        <Button variant="primary" loading={submitting} onClick={onSubmit}>
          <Save size={16} /> Saqlash
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          <X size={16} /> Bekor
        </Button>
      </div>
    </Card>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <div className="text-xs text-secondary mb-1">{label}</div>
    {children}
  </div>
);

const formatDate = (iso: string): string => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
};

export default KpiPlansTab;
