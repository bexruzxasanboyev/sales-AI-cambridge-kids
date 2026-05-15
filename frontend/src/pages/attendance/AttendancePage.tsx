import React, { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, CalendarCheck, CalendarX, ChevronLeft, ChevronRight, Users, Info } from "lucide-react";
import toast from "react-hot-toast";
import { plansService, ManagerScheduleData } from "../../services/plans.service";
import Card from "../../components/ui/Card";

const MONTH_NAMES = [
  "Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun",
  "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr",
];
const WEEKDAYS_SHORT = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];

// 0=ish kuni (keldi, belgisiz), 1=dam kuni, 2=kelmadi
const STATUS_COLORS = ["transparent", "#e6a020", "#e64545"];
const STATUS_LABELS = ["Keldi (ish kuni)", "Dam kuni", "Kelmadi"];

const pad = (n: number) => String(n).padStart(2, "0");

const AttendancePage: React.FC = () => {
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  });
  const [noteModal, setNoteModal] = useState<{
    managerId: string; managerName: string; date: string; currentNote: string;
  } | null>(null);
  const [noteText, setNoteText] = useState("");

  const { data: schedules, isLoading } = useQuery<ManagerScheduleData[]>({
    queryKey: ["attendance-schedules", month],
    queryFn: () => plansService.getAllSchedules(month),
  });

  const updateMutation = useMutation({
    mutationFn: ({ managerId, date, status, note }: { managerId: string; date: string; status: number; note?: string }) =>
      plansService.updateScheduleDay(managerId, date, status, note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["attendance-schedules"] });
    },
    onError: () => toast.error("Xatolik yuz berdi"),
  });

  const [year, mon] = month.split("-").map(Number);
  const daysInMonth = new Date(year, mon, 0).getDate();
  const firstDayOfWeek = (new Date(year, mon - 1, 1).getDay() + 6) % 7; // Du=0

  const monthLabel = `${MONTH_NAMES[mon - 1]} ${year}`;

  const prevMonth = () => {
    const d = new Date(year, mon - 2, 1);
    setMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  };
  const nextMonth = () => {
    const d = new Date(year, mon, 1);
    setMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  };
  const currentMonth = () => {
    const now = new Date();
    setMonth(`${now.getFullYear()}-${pad(now.getMonth() + 1)}`);
  };

  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCellClick = (managerId: string, day: number) => {
    if (clickTimer.current) {
      clearTimeout(clickTimer.current);
      clickTimer.current = null;
      handleDoubleClick(managerId, day);
      return;
    }
    clickTimer.current = setTimeout(() => {
      clickTimer.current = null;
      const date = `${month}-${pad(day)}`;
      const manager = schedules?.find((m) => m.id === managerId);
      const existing = manager?.days.find((d) => d.date === date);
      const currentStatus = existing?.status || 0;
      updateMutation.mutate({
        managerId,
        date,
        status: currentStatus === 0 ? 1 : 0,
      });
    }, 220);
  };

  const handleDoubleClick = (managerId: string, day: number) => {
    const date = `${month}-${pad(day)}`;
    const manager = schedules?.find((m) => m.id === managerId);
    const existing = manager?.days.find((d) => d.date === date);
    setNoteModal({
      managerId,
      managerName: manager?.name || "",
      date,
      currentNote: existing?.note || "",
    });
    setNoteText(existing?.note || "");
  };

  const confirmNote = () => {
    if (!noteModal) return;
    updateMutation.mutate({
      managerId: noteModal.managerId,
      date: noteModal.date,
      status: 2,
      note: noteText || undefined,
    });
    setNoteModal(null);
    setNoteText("");
  };

  const clearDay = () => {
    if (!noteModal) return;
    updateMutation.mutate({
      managerId: noteModal.managerId,
      date: noteModal.date,
      status: 0,
    });
    setNoteModal(null);
    setNoteText("");
  };

  // Stats
  const stats = useMemo(() => {
    if (!schedules) return { total: 0, workDays: 0, restDays: 0, absent: 0 };
    const totalCells = schedules.length * daysInMonth;
    let rest = 0, absent = 0;
    for (const m of schedules) {
      for (const d of m.days) {
        if (d.date.startsWith(month)) {
          if (d.status === 1) rest += 1;
          else if (d.status === 2) absent += 1;
        }
      }
    }
    return {
      total: schedules.length,
      workDays: totalCells - rest - absent,
      restDays: rest,
      absent,
    };
  }, [schedules, daysInMonth, month]);

  // Kun raqami ustuni sarlavhasi (hafta kuni)
  const dayHeaders = useMemo(() => {
    const arr: Array<{ day: number; weekday: number; isWeekend: boolean; isToday: boolean }> = [];
    const today = new Date();
    const isCurrentMonth = today.getFullYear() === year && today.getMonth() + 1 === mon;
    for (let i = 0; i < daysInMonth; i++) {
      const weekday = (firstDayOfWeek + i) % 7;
      arr.push({
        day: i + 1,
        weekday,
        isWeekend: weekday >= 5,
        isToday: isCurrentMonth && today.getDate() === i + 1,
      });
    }
    return arr;
  }, [daysInMonth, firstDayOfWeek, year, mon]);

  return (
    <div className="pb-10">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <CalendarCheck size={24} className="text-amber-400" />
            Davomat
          </h1>
          <p className="text-sm text-secondary mt-1">
            Kelmagan va dam kunlarni belgilab boring — ish kuni (keldi) belgi qo'yilmaydi
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={prevMonth}
            className="p-2 rounded-lg border border-border text-secondary hover:text-white hover:bg-primary transition-colors"
            aria-label="Oldingi oy"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="min-w-[160px] text-center px-4 py-2 rounded-lg border border-border bg-card">
            <div className="text-sm font-semibold text-white capitalize">{monthLabel}</div>
          </div>
          <button
            onClick={nextMonth}
            className="p-2 rounded-lg border border-border text-secondary hover:text-white hover:bg-primary transition-colors"
            aria-label="Keyingi oy"
          >
            <ChevronRight size={18} />
          </button>
          <button
            onClick={currentMonth}
            className="px-3 py-2 text-xs rounded-lg border border-border text-secondary hover:text-white hover:bg-primary transition-colors"
          >
            Bugun
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Card className="!p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: "rgba(59,94,245,0.15)" }}>
              <Users size={18} className="text-accent" />
            </div>
            <div>
              <div className="text-xs text-secondary">Menejerlar</div>
              <div className="text-xl font-bold text-white">{stats.total}</div>
            </div>
          </div>
        </Card>
        <Card className="!p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: "rgba(47,204,110,0.15)" }}>
              <Calendar size={18} className="text-green-400" />
            </div>
            <div>
              <div className="text-xs text-secondary">Keldi</div>
              <div className="text-xl font-bold text-white">{stats.workDays}</div>
            </div>
          </div>
        </Card>
        <Card className="!p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: "rgba(230,160,32,0.15)" }}>
              <Calendar size={18} style={{ color: "#e6a020" }} />
            </div>
            <div>
              <div className="text-xs text-secondary">Dam kunlari</div>
              <div className="text-xl font-bold text-white">{stats.restDays}</div>
            </div>
          </div>
        </Card>
        <Card className="!p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: "rgba(230,69,69,0.15)" }}>
              <CalendarX size={18} className="text-danger" />
            </div>
            <div>
              <div className="text-xs text-secondary">Kelmagan</div>
              <div className="text-xl font-bold text-white">{stats.absent}</div>
            </div>
          </div>
        </Card>
      </div>

      {/* Legend & usage */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4 px-4 py-3 rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded-sm bg-primary border border-border" />
            <span className="text-secondary">Keldi (ish kuni) — default</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded-sm" style={{ backgroundColor: "#e6a020" }} />
            <span className="text-secondary">Dam kuni (1 marta bosish)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded-sm" style={{ backgroundColor: "#e64545" }} />
            <span className="text-secondary">Kelmadi (2 marta bosish)</span>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-secondary">
          <Info size={14} />
          <span>Ishga keldi — belgi qo'ymang. 1×bosish — dam kuni, 2×bosish — kelmadi + izoh</span>
        </div>
      </div>

      {/* Calendar table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="p-10 text-center text-secondary">Yuklanmoqda...</div>
        ) : !schedules || schedules.length === 0 ? (
          <div className="p-10 text-center">
            <CalendarCheck size={32} className="mx-auto mb-3 text-secondary opacity-60" />
            <p className="text-sm text-white font-medium">Davomat yoqilgan menejer yo'q</p>
            <p className="text-xs text-secondary mt-1">
              Menejerni tahrirlash sahifasida "Davomat tizimi" toggle'ini yoqing.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse" style={{ minWidth: `${220 + daysInMonth * 36}px` }}>
              <thead>
                <tr className="border-b border-border">
                  <th
                    className="text-left py-3 px-4 text-xs text-secondary font-semibold sticky left-0 z-10 w-56"
                    style={{ backgroundColor: "var(--color-card-bg)" }}
                  >
                    Menejer
                  </th>
                  {dayHeaders.map(({ day, weekday, isWeekend, isToday }) => (
                    <th
                      key={day}
                      className="text-center py-2 font-normal"
                      style={{ width: "36px", minWidth: "36px" }}
                    >
                      <div
                        className={`text-[10px] ${isWeekend ? "text-danger/70" : "text-secondary"}`}
                      >
                        {WEEKDAYS_SHORT[weekday]}
                      </div>
                      <div
                        className={`text-xs mt-0.5 font-semibold ${
                          isToday
                            ? "text-accent"
                            : isWeekend
                              ? "text-danger"
                              : "text-white"
                        }`}
                      >
                        {day}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {schedules.map((manager, idx) => {
                  const mgrRest = manager.days.filter((d) => d.status === 1 && d.date.startsWith(month)).length;
                  const mgrAbsent = manager.days.filter((d) => d.status === 2 && d.date.startsWith(month)).length;
                  const mgrWork = daysInMonth - mgrRest - mgrAbsent;
                  const rowBg = idx % 2 === 1 ? "var(--color-row-alt)" : "var(--color-card-bg)";
                  return (
                    <tr
                      key={manager.id}
                      style={{ backgroundColor: rowBg }}
                    >
                      <td
                        className="py-2.5 px-4 sticky left-0 z-10"
                        style={{ backgroundColor: rowBg }}
                      >
                        <div className="flex items-center gap-3">
                          {manager.photoUrl ? (
                            <img
                              src={manager.photoUrl}
                              alt={manager.name}
                              className="w-8 h-8 rounded-full object-cover flex-shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold text-white"
                              style={{ background: "linear-gradient(135deg, #8b5cf6, #3b5ef5)" }}
                            >
                              {manager.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-sm text-white font-medium truncate">{manager.name}</div>
                            <div className="text-[10px] text-secondary mt-0.5 flex items-center gap-2">
                              <span className="text-green-400">{mgrWork}✓</span>
                              <span style={{ color: "#e6a020" }}>{mgrRest}●</span>
                              <span className="text-danger">{mgrAbsent}✗</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      {dayHeaders.map(({ day, isWeekend, isToday }) => {
                        const date = `${month}-${pad(day)}`;
                        const schedule = manager.days.find((d) => d.date === date);
                        const status = schedule?.status || 0;
                        const bgColor = STATUS_COLORS[status];
                        return (
                          <td key={day} className="p-1 text-center" style={{ width: "36px" }}>
                            <button
                              onClick={() => handleCellClick(manager.id, day)}
                              className="w-7 h-7 rounded-md border transition-all hover:scale-110 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-accent"
                              style={{
                                backgroundColor: status > 0
                                  ? bgColor
                                  : isWeekend
                                    ? "rgba(124,124,154,0.08)"
                                    : "var(--color-primary-bg)",
                                borderColor: status > 0
                                  ? bgColor
                                  : isToday
                                    ? "var(--color-accent, #3b5ef5)"
                                    : "var(--color-border)",
                                borderWidth: isToday && status === 0 ? "2px" : "1px",
                              }}
                              title={`${day} ${monthLabel} — ${STATUS_LABELS[status]}${schedule?.note ? `\n📝 ${schedule.note}` : ""}`}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Note modal */}
      {noteModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setNoteModal(null)} />
          <div className="relative bg-card border border-border rounded-2xl p-6 w-full max-w-md z-10 shadow-2xl">
            <div className="flex items-center gap-3 mb-1">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ backgroundColor: "rgba(230,69,69,0.15)" }}>
                <CalendarX size={18} className="text-danger" />
              </div>
              <div>
                <h4 className="text-white font-semibold text-base">Kelmagan kun</h4>
                <p className="text-xs text-secondary">{noteModal.managerName} · {noteModal.date}</p>
              </div>
            </div>
            <div className="mt-5">
              <label className="block text-xs text-secondary mb-1.5">
                Sabab (ixtiyoriy)
              </label>
              <textarea
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Masalan: Kasallik, shaxsiy sabab, ta'til..."
                className="w-full px-3 py-2.5 bg-primary border border-border rounded-xl text-sm text-white resize-none focus:outline-none focus:border-accent transition-colors"
                rows={3}
                autoFocus
              />
            </div>
            <div className="flex justify-between items-center gap-2 mt-5">
              <button
                onClick={clearDay}
                className="px-3 py-2 text-xs text-secondary hover:text-white transition-colors"
                title="Bu kun belgisini olib tashlash"
              >
                Belgini olib tashlash
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => setNoteModal(null)}
                  className="px-4 py-2 text-sm text-secondary hover:text-white transition-colors rounded-lg"
                >
                  Bekor
                </button>
                <button
                  onClick={confirmNote}
                  className="px-4 py-2 text-sm bg-danger text-white rounded-lg hover:bg-danger/80 transition-colors font-medium"
                >
                  Tasdiqlash
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AttendancePage;
