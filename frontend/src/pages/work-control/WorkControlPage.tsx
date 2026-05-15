/**
 * WorkControlPage — Kunlik kontrol (EDIT-010/011/013).
 *
 *  - Bugungi kel/ket vaqti + ish vaqti per menejer
 *  - Jami call duration + unique mijozlar soni + o'rtacha
 *  - O'rtacha kelish/ketish vaqti vizuali (bar chart)
 *  - Admin uchun manuel check-in/check-out
 *
 * Toshkent timezone (UTC+5). Norm 7:30 (450 min).
 */
import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Clock,
  Phone,
  Users,
  CheckCircle2,
  AlertCircle,
  XCircle,
  LogIn,
  LogOut,
  Calendar,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  Legend,
  Cell,
} from "recharts";
import Card from "../../components/ui/Card";
import Skeleton from "../../components/ui/Skeleton";
import {
  workControlService,
  WorkAverageRow,
  WorkControlManagerRow,
} from "../../services/work-control.service";

const pad2 = (n: number) => String(n).padStart(2, "0");
const todayStr = () => {
  // Toshkent timezone bugungi sana
  const now = new Date();
  const t = new Date(now.getTime() + 5 * 60 * 60_000);
  return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`;
};

const NORM_MIN = 450; // 7:30

const statusBadge = (s: WorkControlManagerRow["status"]) => {
  if (s === "working") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs" style={{ background: "#22c55e22", color: "#22c55e" }}>
        <CheckCircle2 size={12} /> Ishlamoqda
      </span>
    );
  }
  if (s === "left") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs" style={{ background: "#6366f122", color: "#6366f1" }}>
        <LogOut size={12} /> Ketgan
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs" style={{ background: "#ef444422", color: "#ef4444" }}>
      <XCircle size={12} /> Kelmagan
    </span>
  );
};

const WorkControlPage: React.FC = () => {
  const qc = useQueryClient();
  const [date, setDate] = useState<string>(todayStr());
  const [tab, setTab] = useState<"today" | "averages">("today");

  const { data: today, isLoading: todayLoading } = useQuery({
    queryKey: ["work-control-today", date],
    queryFn: () => workControlService.getToday(date),
  });

  const { data: averages, isLoading: avgLoading } = useQuery({
    queryKey: ["work-control-averages"],
    queryFn: () => workControlService.getAverages(),
    enabled: tab === "averages",
  });

  const checkInMut = useMutation({
    mutationFn: (managerId: string) => workControlService.checkIn(managerId),
    onSuccess: () => {
      toast.success("Check-in qilindi");
      qc.invalidateQueries({ queryKey: ["work-control-today"] });
    },
    onError: () => toast.error("Xatolik"),
  });

  const checkOutMut = useMutation({
    mutationFn: (managerId: string) => workControlService.checkOut(managerId),
    onSuccess: () => {
      toast.success("Check-out qilindi");
      qc.invalidateQueries({ queryKey: ["work-control-today"] });
    },
    onError: (e: any) => {
      const msg = e?.response?.data?.error || "Xatolik";
      toast.error(msg);
    },
  });

  const stats = useMemo(() => {
    if (!today) return { working: 0, left: 0, absent: 0, normMet: 0, totalCallSec: 0 };
    let working = 0, left = 0, absent = 0, normMet = 0, totalCallSec = 0;
    for (const m of today.managers) {
      if (m.status === "working") working++;
      else if (m.status === "left") left++;
      else absent++;
      if (m.normMet) normMet++;
      totalCallSec += m.callDurationSec;
    }
    return { working, left, absent, normMet, totalCallSec };
  }, [today]);

  return (
    <div className="px-4 md:px-6 py-4 space-y-4 max-w-7xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>
            Kunlik kontrol
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            Sotuvchilar ish vaqti, qo'ng'iroqlar va o'rtacha kel/ket vaqti (Toshkent)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Calendar size={16} style={{ color: "var(--text-secondary)" }} />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            max={todayStr()}
            className="bg-card border border-border rounded-md px-2 py-1 text-sm"
            style={{ color: "var(--text-primary)" }}
          />
          <button
            onClick={() => setDate(todayStr())}
            className="px-2 py-1 text-xs rounded-md border border-border hover:bg-card-hover"
            style={{ color: "var(--text-secondary)" }}
          >
            Bugun
          </button>
        </div>
      </div>

      {/* Tablar */}
      <div className="flex gap-2 border-b border-border">
        <button
          onClick={() => setTab("today")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            tab === "today" ? "border-primary" : "border-transparent"
          }`}
          style={{ color: tab === "today" ? "var(--text-primary)" : "var(--text-secondary)" }}
        >
          Bugungi jadval
        </button>
        <button
          onClick={() => setTab("averages")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            tab === "averages" ? "border-primary" : "border-transparent"
          }`}
          style={{ color: tab === "averages" ? "var(--text-primary)" : "var(--text-secondary)" }}
        >
          O'rtacha (vizual)
        </button>
      </div>

      {tab === "today" ? (
        <>
          {/* Stat kartalar */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <StatCard label="Ishlamoqda" value={String(stats.working)} color="#22c55e" icon={<CheckCircle2 size={18} />} />
            <StatCard label="Ketgan" value={String(stats.left)} color="#6366f1" icon={<LogOut size={18} />} />
            <StatCard label="Kelmagan" value={String(stats.absent)} color="#ef4444" icon={<XCircle size={18} />} />
            <StatCard label="Norm bajardi" value={String(stats.normMet)} color="#f59e0b" icon={<Clock size={18} />} />
            <StatCard label="Jami calls" value={secToHMS(stats.totalCallSec)} color="#06b6d4" icon={<Phone size={18} />} />
          </div>

          {todayLoading ? (
            <Skeleton className="h-72 rounded-xl" />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left border-b border-border">
                      <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>Menejer</th>
                      <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>Keldi</th>
                      <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>Ketdi</th>
                      <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>Ish vaqti</th>
                      <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>Status</th>
                      <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>
                        <span className="inline-flex items-center gap-1"><Phone size={12}/> Calls</span>
                      </th>
                      <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>
                        <span className="inline-flex items-center gap-1"><Users size={12}/> Mijoz</span>
                      </th>
                      <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>Jami</th>
                      <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>O'rt./mij.</th>
                      <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>Boshqaruv</th>
                    </tr>
                  </thead>
                  <tbody>
                    {today?.managers.length === 0 && (
                      <tr><td colSpan={10} className="py-8 text-center text-secondary">Menejerlar topilmadi</td></tr>
                    )}
                    {today?.managers.map((m) => (
                      <tr key={m.managerId} className="border-b border-border last:border-0 hover:bg-card-hover">
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            {m.photoUrl ? (
                              <img src={m.photoUrl} alt={m.name} className="w-7 h-7 rounded-full object-cover" />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-card-hover flex items-center justify-center text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                                {m.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="flex flex-col leading-tight">
                              <span style={{ color: "var(--text-primary)" }} className="font-medium">{m.name}</span>
                              {m.role && <span className="text-xs" style={{ color: "var(--text-secondary)" }}>{m.role}</span>}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2 font-mono" style={{ color: "var(--text-primary)" }}>{m.checkInTime || "—"}</td>
                        <td className="px-3 py-2 font-mono" style={{ color: "var(--text-primary)" }}>{m.checkOutTime || "—"}</td>
                        <td className="px-3 py-2 font-mono">
                          {m.workHM ? (
                            <span className={m.normMet ? "text-emerald-500" : m.status === "working" ? "text-amber-500" : "text-rose-500"}>
                              {m.workHM}
                            </span>
                          ) : <span style={{ color: "var(--text-secondary)" }}>—</span>}
                        </td>
                        <td className="px-3 py-2">{statusBadge(m.status)}</td>
                        <td className="px-3 py-2" style={{ color: "var(--text-primary)" }}>{m.callCount}</td>
                        <td className="px-3 py-2" style={{ color: "var(--text-primary)" }}>{m.uniqueClients}</td>
                        <td className="px-3 py-2 font-mono" style={{ color: "var(--text-primary)" }}>{m.callDurationHMS}</td>
                        <td className="px-3 py-2 font-mono" style={{ color: "var(--text-primary)" }}>{m.avgPerClientStr}</td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-1">
                            {m.status === "absent" && (
                              <button
                                onClick={() => checkInMut.mutate(m.managerId)}
                                disabled={checkInMut.isPending}
                                title="Manuel /keldim"
                                className="px-2 py-1 text-xs rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-500 inline-flex items-center gap-1"
                              >
                                <LogIn size={12} /> Keldi
                              </button>
                            )}
                            {m.status === "working" && (
                              <button
                                onClick={() => checkOutMut.mutate(m.managerId)}
                                disabled={checkOutMut.isPending}
                                title="Manuel /ketdim"
                                className="px-2 py-1 text-xs rounded-md bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-500 inline-flex items-center gap-1"
                              >
                                <LogOut size={12} /> Ketdi
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Eslatma */}
          <Card>
            <div className="flex items-start gap-2 text-sm">
              <AlertCircle size={16} className="mt-0.5" style={{ color: "var(--text-secondary)" }} />
              <div style={{ color: "var(--text-secondary)" }}>
                <p>
                  <b>Norm:</b> {today?.normHM || "7:30"} obyazatelno. Sotuvchi Telegram'da <code>/keldim</code> va <code>/ketdim</code> buyruqlari bilan o'zini belgilaydi.
                </p>
                <p className="mt-1">
                  <b>O'rtacha har mijozga:</b> jami_call_vaqti / mijozlar_soni — masalan 74 min / 64 ta = 1.16 min har mijozga.
                </p>
              </div>
            </div>
          </Card>
        </>
      ) : (
        <AveragesView averages={averages?.managers || []} isLoading={avgLoading} />
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Sub-komponentlar
// ─────────────────────────────────────────────────────────────────────────────

const StatCard: React.FC<{ label: string; value: string; color: string; icon: React.ReactNode }> = ({ label, value, color, icon }) => (
  <Card className="!p-3">
    <div className="flex items-center gap-2">
      <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: color + "22", color }}>
        {icon}
      </div>
      <div className="flex flex-col leading-tight">
        <span className="text-xs" style={{ color: "var(--text-secondary)" }}>{label}</span>
        <span className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>{value}</span>
      </div>
    </div>
  </Card>
);

const AveragesView: React.FC<{ averages: WorkAverageRow[]; isLoading: boolean }> = ({ averages, isLoading }) => {
  // Chart uchun: kel va ket vaqtini soatlar (decimal)ga aylantirib chiqaramiz.
  const chartData = useMemo(() => {
    return averages
      .filter((m) => m.avgCheckInMinutes !== null && m.avgCheckOutMinutes !== null)
      .map((m) => ({
        name: m.name.length > 12 ? m.name.slice(0, 11) + "…" : m.name,
        keldi: (m.avgCheckInMinutes || 0) / 60,
        ketdi: (m.avgCheckOutMinutes || 0) / 60,
        ish: (m.avgWorkMinutes || 0) / 60,
        kelTxt: m.avgCheckInTime,
        ketTxt: m.avgCheckOutTime,
        ishHM: m.avgWorkHM,
        sessions: m.sessionCount,
      }))
      .sort((a, b) => a.keldi - b.keldi);
  }, [averages]);

  if (isLoading) return <Skeleton className="h-96 rounded-xl" />;

  if (chartData.length === 0) {
    return (
      <Card>
        <div className="py-12 text-center">
          <Clock size={32} className="mx-auto mb-2 opacity-40" style={{ color: "var(--text-secondary)" }} />
          <p className="text-secondary">Hali check-out qilingan sessiyalar yo'q. Sotuvchilar /keldim → /ketdim qilgandan keyin vizual ko'rinadi.</p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card title="O'rtacha kelish / ketish vaqti (soat, Toshkent)" subtitle="Bar chart — har menejer uchun o'rtacha kel/ket vaqti">
        <div className="h-96">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, bottom: 30, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} stroke="var(--text-secondary)" fontSize={11} />
              <YAxis domain={[6, 22]} ticks={[6, 9, 12, 15, 18, 21]} tickFormatter={(v) => `${v}:00`} stroke="var(--text-secondary)" fontSize={11} />
              <Tooltip
                contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)" }}
                formatter={(value: any, name: any, p: any) => {
                  if (name === "Keldi") return [p.payload.kelTxt || "—", "Keldi"];
                  if (name === "Ketdi") return [p.payload.ketTxt || "—", "Ketdi"];
                  return [value, name];
                }}
              />
              <Legend wrapperStyle={{ paddingTop: 12 }} />
              <Bar dataKey="keldi" name="Keldi" fill="#22c55e" radius={[4, 4, 0, 0]} />
              <Bar dataKey="ketdi" name="Ketdi" fill="#6366f1" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="O'rtacha ish vaqti (soat)" subtitle="Norm 7:30 (450 min)">
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, bottom: 30, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} stroke="var(--text-secondary)" fontSize={11} />
              <YAxis domain={[0, 12]} stroke="var(--text-secondary)" fontSize={11} />
              <Tooltip
                contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)" }}
                formatter={(_v: any, _n: any, p: any) => [p.payload.ishHM || "—", "Ish vaqti"]}
              />
              <Bar dataKey="ish" name="Ish vaqti" radius={[4, 4, 0, 0]}>
                {chartData.map((entry, i) => (
                  <Cell key={i} fill={entry.ish >= 7.5 ? "#22c55e" : "#f59e0b"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Per-menejer o'rtacha (jadval)">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b border-border">
                <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>Menejer</th>
                <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>O'rtacha kel</th>
                <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>O'rtacha ket</th>
                <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>O'rt. ish vaqti</th>
                <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>Sessiyalar</th>
                <th className="px-3 py-2 font-medium" style={{ color: "var(--text-secondary)" }}>Norm</th>
              </tr>
            </thead>
            <tbody>
              {averages.map((m) => (
                <tr key={m.managerId} className="border-b border-border last:border-0">
                  <td className="px-3 py-2" style={{ color: "var(--text-primary)" }}>{m.name}</td>
                  <td className="px-3 py-2 font-mono" style={{ color: "var(--text-primary)" }}>{m.avgCheckInTime || "—"}</td>
                  <td className="px-3 py-2 font-mono" style={{ color: "var(--text-primary)" }}>{m.avgCheckOutTime || "—"}</td>
                  <td className="px-3 py-2 font-mono">
                    {m.avgWorkHM ? (
                      <span className={(m.avgWorkMinutes || 0) >= NORM_MIN ? "text-emerald-500" : "text-amber-500"}>
                        {m.avgWorkHM}
                      </span>
                    ) : <span style={{ color: "var(--text-secondary)" }}>—</span>}
                  </td>
                  <td className="px-3 py-2" style={{ color: "var(--text-primary)" }}>{m.sessionCount}</td>
                  <td className="px-3 py-2">
                    {m.avgWorkMinutes === null ? (
                      <span style={{ color: "var(--text-secondary)" }}>—</span>
                    ) : m.avgWorkMinutes >= NORM_MIN ? (
                      <span className="text-emerald-500 inline-flex items-center gap-1"><CheckCircle2 size={12}/> Bajardi</span>
                    ) : (
                      <span className="text-amber-500 inline-flex items-center gap-1"><AlertCircle size={12}/> Yetmadi</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

const secToHMS = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (h > 0) return `${h}:${pad2(m)}:${pad2(ss)}`;
  return `${m}:${pad2(ss)}`;
};

export default WorkControlPage;
