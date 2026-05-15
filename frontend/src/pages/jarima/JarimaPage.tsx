// EDIT-014 — Jarima (kech qolish/kelmaslik) sahifasi.
//
// Admin uchun:
//   - Bugungi jarimalar table (per sotuvchi)
//   - Sozlash form (workStartTime, delayThresholdMin, ratePerMin, absenceFee)
//   - To'langan deb belgilash / qayta hisoblash
//
// Sotuvchi (manager role) — faqat o'z tarixini ko'radi (boshqacha sahifa orqali).
import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Clock,
  AlertCircle,
  CheckCircle2,
  Settings,
  RefreshCw,
  Calendar,
  TrendingDown,
} from "lucide-react";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import { useAuth } from "../../store/authStore";
import {
  jarimaService,
  JarimaRecord,
  JarimaRule,
} from "../../services/jarima.service";

const formatUzs = (amount: number): string => {
  return amount.toLocaleString("uz-UZ") + " so'm";
};

const formatDate = (iso: string): string => {
  const d = new Date(iso);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  return `${dd}.${mm}.${yyyy}`;
};

const todayDateInput = (): string => {
  const d = new Date();
  // Toshkent kuni (UTC+5)
  const tashMs = d.getTime() + 5 * 60 * 60 * 1000;
  const t = new Date(tashMs);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(
    t.getUTCDate(),
  ).padStart(2, "0")}`;
};

const JarimaPage: React.FC = () => {
  const { userRole } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = userRole === "company";

  const [selectedDate, setSelectedDate] = useState(todayDateInput());
  const [showSettings, setShowSettings] = useState(false);

  // Bugungi/tanlangan kun jarimalari
  const { data: dayData, isLoading: dayLoading } = useQuery({
    queryKey: ["jarima-by-date", selectedDate],
    queryFn: () => jarimaService.getByDate(selectedDate),
  });

  // Kompaniya qoidalari
  const { data: rule } = useQuery({
    queryKey: ["jarima-rules"],
    queryFn: () => jarimaService.getRules(),
  });

  const markPaidMut = useMutation({
    mutationFn: ({ id, paid }: { id: string; paid: boolean }) =>
      jarimaService.markPaid(id, paid),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jarima-by-date"] });
      toast.success("Yangilandi");
    },
    onError: () => toast.error("Xato"),
  });

  const recomputeMut = useMutation({
    mutationFn: (date: string) => jarimaService.recompute(date),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["jarima-by-date"] });
      toast.success(`${data.processed} ta yozuv qayta hisoblandi`);
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.error || "Xato";
      toast.error(msg);
    },
  });

  const totals = useMemo(() => {
    if (!dayData) return { total: 0, unpaid: 0, absent: 0, delayed: 0, onTime: 0 };
    const total = dayData.totalAmount;
    const unpaid = dayData.totalUnpaid;
    let absent = 0;
    let delayed = 0;
    let onTime = 0;
    for (const r of dayData.records) {
      if (r.delayMin === null) absent++;
      else if (r.amount > 0) delayed++;
      else onTime++;
    }
    return { total, unpaid, absent, delayed, onTime };
  }, [dayData]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Jarima tizimi</h1>
          <p className="text-sm text-secondary mt-1">
            Kech qolish va kelmaslik uchun avtomat jarima
          </p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => setShowSettings((v) => !v)}
            >
              <Settings size={16} /> Sozlash
            </Button>
            <Button
              variant="primary"
              loading={recomputeMut.isPending}
              onClick={() => recomputeMut.mutate(selectedDate)}
            >
              <RefreshCw size={16} /> Qayta hisoblash
            </Button>
          </div>
        )}
      </div>

      {/* Settings panel (admin) */}
      {isAdmin && showSettings && <SettingsPanel rule={rule || null} />}

      {/* Date picker + stats */}
      <Card>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Calendar size={18} className="text-secondary" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              max={todayDateInput()}
              className="bg-card border border-border rounded-lg px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex gap-4 text-sm">
            <Stat
              icon={<TrendingDown size={14} className="text-danger" />}
              label="Jami jarima"
              value={formatUzs(totals.total)}
              color="#e64545"
            />
            <Stat
              icon={<AlertCircle size={14} className="text-warning" />}
              label="To'lanmagan"
              value={formatUzs(totals.unpaid)}
              color="#f59e0b"
            />
          </div>
        </div>
        <div className="mt-3 flex gap-3 flex-wrap text-xs">
          <Pill label={`${totals.onTime} ta vaqtida`} color="#22c55e" />
          <Pill label={`${totals.delayed} ta kech`} color="#f59e0b" />
          <Pill label={`${totals.absent} ta kelmagan`} color="#e64545" />
        </div>
      </Card>

      {/* Table */}
      <Card title="Sotuvchilar bo'yicha">
        {dayLoading ? (
          <div className="text-sm text-secondary p-4">Yuklanyapti...</div>
        ) : (dayData?.records || []).length === 0 ? (
          <div className="text-sm text-secondary p-4">
            {rule?.isActive
              ? "Bu kunda hech qanday jarima yo'q (yoki cron hali ishlamagan)."
              : "Jarima qoidasi sozlanmagan. Sozlash bo'limidan boshlang."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-secondary uppercase border-b border-border">
                <tr>
                  <th className="text-left py-2 px-2">Sotuvchi</th>
                  <th className="text-left py-2 px-2">Holat</th>
                  <th className="text-right py-2 px-2">Kechikish</th>
                  <th className="text-right py-2 px-2">Jarima</th>
                  <th className="text-center py-2 px-2">To'lov</th>
                </tr>
              </thead>
              <tbody>
                {(dayData?.records || []).map((r) => (
                  <RecordRow
                    key={r.id}
                    record={r}
                    isAdmin={isAdmin}
                    onMarkPaid={(id, paid) => markPaidMut.mutate({ id, paid })}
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

// ─── Stat (mini) ─────────────────────────────────────────────────────────────
const Stat: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
  color: string;
}> = ({ icon, label, value, color }) => (
  <div className="flex items-center gap-2">
    {icon}
    <div>
      <div className="text-xs text-secondary">{label}</div>
      <div className="font-semibold" style={{ color }}>
        {value}
      </div>
    </div>
  </div>
);

const Pill: React.FC<{ label: string; color: string }> = ({ label, color }) => (
  <span
    className="px-2 py-0.5 rounded-full font-medium"
    style={{ background: `${color}20`, color }}
  >
    {label}
  </span>
);

// ─── Record row ──────────────────────────────────────────────────────────────
const RecordRow: React.FC<{
  record: JarimaRecord;
  isAdmin: boolean;
  onMarkPaid: (id: string, paid: boolean) => void;
}> = ({ record, isAdmin, onMarkPaid }) => {
  const isAbsent = record.delayMin === null;
  const hasFee = record.amount > 0;
  const statusColor = isAbsent ? "#e64545" : hasFee ? "#f59e0b" : "#22c55e";
  const statusLabel = isAbsent
    ? "Kelmagan"
    : hasFee
      ? "Kech qoldi"
      : "Vaqtida";

  return (
    <tr className="border-b border-border last:border-b-0 hover:bg-card/50">
      <td className="py-2 px-2">
        <div className="flex items-center gap-2">
          {record.managerPhotoUrl ? (
            <img
              src={record.managerPhotoUrl}
              alt={record.managerName || ""}
              className="w-7 h-7 rounded-full object-cover"
            />
          ) : (
            <div className="w-7 h-7 rounded-full bg-border flex items-center justify-center text-xs">
              {(record.managerName || "—").substring(0, 1).toUpperCase()}
            </div>
          )}
          <div className="font-medium">{record.managerName}</div>
        </div>
      </td>
      <td className="py-2 px-2">
        <span
          className="text-xs px-2 py-0.5 rounded-full font-medium"
          style={{ background: `${statusColor}20`, color: statusColor }}
        >
          {statusLabel}
        </span>
        {record.reason && (
          <div className="text-[10px] text-secondary mt-0.5">{record.reason}</div>
        )}
      </td>
      <td className="py-2 px-2 text-right">
        {isAbsent ? (
          <span className="text-secondary">—</span>
        ) : (
          <span>{record.delayMin} min</span>
        )}
      </td>
      <td className="py-2 px-2 text-right font-mono">
        <span style={{ color: hasFee || isAbsent ? "#e64545" : "var(--text-secondary)" }}>
          {record.amount > 0 ? formatUzs(record.amount) : "—"}
        </span>
      </td>
      <td className="py-2 px-2 text-center">
        {record.amount === 0 ? (
          <span className="text-xs text-secondary">—</span>
        ) : record.paid ? (
          <button
            disabled={!isAdmin}
            onClick={() => onMarkPaid(record.id, false)}
            className="inline-flex items-center gap-1 text-xs text-success"
            title={isAdmin ? "Bekor qilish" : ""}
          >
            <CheckCircle2 size={14} /> To'landi
          </button>
        ) : (
          <button
            disabled={!isAdmin}
            onClick={() => onMarkPaid(record.id, true)}
            className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md bg-border hover:bg-border/80 disabled:opacity-50"
          >
            <Clock size={12} /> Belgilash
          </button>
        )}
      </td>
    </tr>
  );
};

// ─── Settings panel ──────────────────────────────────────────────────────────
const SettingsPanel: React.FC<{ rule: JarimaRule | null }> = ({ rule }) => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    workStartTime: rule?.workStartTime || "09:00",
    delayThresholdMin: rule?.delayThresholdMin ?? 15,
    ratePerMin: rule?.ratePerMin ?? 5000,
    absenceFee: rule?.absenceFee ?? 50000,
    isActive: rule?.isActive ?? true,
  });

  // Rule yangilanganda formni sinxronlash
  React.useEffect(() => {
    if (rule) {
      setForm({
        workStartTime: rule.workStartTime,
        delayThresholdMin: rule.delayThresholdMin,
        ratePerMin: rule.ratePerMin,
        absenceFee: rule.absenceFee ?? 0,
        isActive: rule.isActive,
      });
    }
  }, [rule]);

  const saveMut = useMutation({
    mutationFn: () => jarimaService.saveRules(form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jarima-rules"] });
      toast.success("Saqlandi");
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.error || "Saqlashda xato";
      toast.error(msg);
    },
  });

  return (
    <Card title="Jarima sozlamalari">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Ish boshlash vaqti (Toshkent)">
          <input
            type="time"
            value={form.workStartTime}
            onChange={(e) => setForm({ ...form, workStartTime: e.target.value })}
            className="bg-card border border-border rounded-lg px-3 py-1.5 text-sm w-full"
          />
          <Hint>Norma: 09:00. Bu vaqtdan keyin kelgan kechikkan hisoblanadi.</Hint>
        </Field>

        <Field label="Kechikish chegarasi (min)">
          <input
            type="number"
            min={0}
            max={240}
            value={form.delayThresholdMin}
            onChange={(e) =>
              setForm({ ...form, delayThresholdMin: Number(e.target.value) || 0 })
            }
            className="bg-card border border-border rounded-lg px-3 py-1.5 text-sm w-full"
          />
          <Hint>
            Default 15 min — shu chegaragacha kechikish "yumshoq" hisoblanadi, jarima yo'q.
          </Hint>
        </Field>

        <Field label="Kechikkan minutga jarima (so'm)">
          <input
            type="number"
            min={0}
            value={form.ratePerMin}
            onChange={(e) => setForm({ ...form, ratePerMin: Number(e.target.value) || 0 })}
            className="bg-card border border-border rounded-lg px-3 py-1.5 text-sm w-full"
          />
          <Hint>Default 5,000 so'm/min. Misol: 30 min kech = 150,000 so'm.</Hint>
        </Field>

        <Field label="Kelmaslik uchun jarima (so'm)">
          <input
            type="number"
            min={0}
            value={form.absenceFee}
            onChange={(e) => setForm({ ...form, absenceFee: Number(e.target.value) || 0 })}
            className="bg-card border border-border rounded-lg px-3 py-1.5 text-sm w-full"
          />
          <Hint>Default 50,000 so'm. 0 qo'ysangiz — kelmaslik uchun jarima yo'q.</Hint>
        </Field>

        <Field label="Status">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            />
            <span className="text-sm">
              {form.isActive ? "Aktiv (cron ishlaydi)" : "O'chirilgan"}
            </span>
          </label>
        </Field>
      </div>

      <div className="mt-4">
        <Button
          variant="primary"
          loading={saveMut.isPending}
          onClick={() => saveMut.mutate()}
        >
          Saqlash
        </Button>
      </div>
    </Card>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div>
    <div className="text-xs text-secondary mb-1">{label}</div>
    {children}
  </div>
);

const Hint: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="text-[11px] text-secondary mt-1 opacity-80">{children}</div>
);

export default JarimaPage;
