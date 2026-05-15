import React, { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, CalendarCheck, CalendarX, ChevronLeft, ChevronRight, Info } from "lucide-react";
import toast from "react-hot-toast";
import { plansService, ScheduleDay } from "../../services/plans.service";

const MONTH_NAMES = [
  "Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun",
  "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr",
];
const WEEKDAYS_SHORT = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];
const STATUS_COLORS = ["transparent", "#e6a020", "#e64545"];
const STATUS_LABELS = ["Keldi (ish kuni)", "Dam kuni", "Kelmadi"];

const pad = (n: number) => String(n).padStart(2, "0");

interface Props {
  managerId: string;
  managerName?: string;
}

const ManagerAttendanceCalendar: React.FC<Props> = ({ managerId, managerName }) => {
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  });
  const [noteModal, setNoteModal] = useState<{ date: string; currentNote: string } | null>(null);
  const [noteText, setNoteText] = useState("");

  const { data: days, isLoading } = useQuery<ScheduleDay[]>({
    queryKey: ["manager-schedule", managerId, month],
    queryFn: () => plansService.getSchedule(managerId, month),
    enabled: !!managerId,
  });

  const updateMutation = useMutation({
    mutationFn: ({ date, status, note }: { date: string; status: number; note?: string }) =>
      plansService.updateScheduleDay(managerId, date, status, note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["manager-schedule", managerId] });
      queryClient.invalidateQueries({ queryKey: ["attendance-schedules"] });
    },
    onError: () => toast.error("Xatolik yuz berdi"),
  });

  const [year, mon] = month.split("-").map(Number);
  const daysInMonth = new Date(year, mon, 0).getDate();
  const firstDayOfWeek = (new Date(year, mon - 1, 1).getDay() + 6) % 7;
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

  const handleCellClick = (day: number) => {
    if (clickTimer.current) {
      clearTimeout(clickTimer.current);
      clickTimer.current = null;
      handleDoubleClick(day);
      return;
    }
    clickTimer.current = setTimeout(() => {
      clickTimer.current = null;
      const date = `${month}-${pad(day)}`;
      const existing = days?.find((d) => d.date === date);
      const currentStatus = existing?.status || 0;
      updateMutation.mutate({ date, status: currentStatus === 0 ? 1 : 0 });
    }, 220);
  };

  const handleDoubleClick = (day: number) => {
    const date = `${month}-${pad(day)}`;
    const existing = days?.find((d) => d.date === date);
    setNoteModal({ date, currentNote: existing?.note || "" });
    setNoteText(existing?.note || "");
  };

  const confirmNote = () => {
    if (!noteModal) return;
    updateMutation.mutate({
      date: noteModal.date,
      status: 2,
      note: noteText || undefined,
    });
    setNoteModal(null);
    setNoteText("");
  };

  const clearDay = () => {
    if (!noteModal) return;
    updateMutation.mutate({ date: noteModal.date, status: 0 });
    setNoteModal(null);
    setNoteText("");
  };

  // Stats
  const stats = useMemo(() => {
    if (!days) return { work: 0, rest: 0, absent: 0 };
    const rest = days.filter((d) => d.status === 1 && d.date.startsWith(month)).length;
    const absent = days.filter((d) => d.status === 2 && d.date.startsWith(month)).length;
    return { work: daysInMonth - rest - absent, rest, absent };
  }, [days, daysInMonth, month]);

  // 7-col grid: leading blank cells + days + trailing to fill last row
  const cells = useMemo(() => {
    const arr: Array<{ day: number | null; weekday: number; isWeekend: boolean; isToday: boolean }> = [];
    const today = new Date();
    const isCurrentMonth = today.getFullYear() === year && today.getMonth() + 1 === mon;
    for (let i = 0; i < firstDayOfWeek; i++) {
      arr.push({ day: null, weekday: i, isWeekend: i >= 5, isToday: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const weekday = (firstDayOfWeek + d - 1) % 7;
      arr.push({
        day: d,
        weekday,
        isWeekend: weekday >= 5,
        isToday: isCurrentMonth && today.getDate() === d,
      });
    }
    while (arr.length % 7 !== 0) {
      const weekday = arr.length % 7;
      arr.push({ day: null, weekday, isWeekend: weekday >= 5, isToday: false });
    }
    return arr;
  }, [firstDayOfWeek, daysInMonth, year, mon]);

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div className="flex items-center gap-2">
          <CalendarCheck size={18} className="text-amber-400" />
          <h4 className="text-sm font-semibold text-white">
            Davomat {managerName ? `— ${managerName}` : ""}
          </h4>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={prevMonth}
            className="p-1.5 rounded-lg border border-border text-secondary hover:text-white hover:bg-primary transition-colors"
            aria-label="Oldingi oy"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="min-w-[130px] text-center px-3 py-1.5 rounded-lg border border-border bg-primary">
            <span className="text-xs font-semibold text-white capitalize">{monthLabel}</span>
          </div>
          <button
            type="button"
            onClick={nextMonth}
            className="p-1.5 rounded-lg border border-border text-secondary hover:text-white hover:bg-primary transition-colors"
            aria-label="Keyingi oy"
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            onClick={currentMonth}
            className="px-2.5 py-1.5 text-[11px] rounded-lg border border-border text-secondary hover:text-white hover:bg-primary transition-colors"
          >
            Bugun
          </button>
        </div>
      </div>

      {/* Mini stats */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="px-3 py-2 rounded-lg border border-border bg-primary flex items-center gap-2">
          <Calendar size={14} className="text-green-400 flex-shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] text-secondary">Keldi</div>
            <div className="text-sm font-bold text-white">{stats.work}</div>
          </div>
        </div>
        <div className="px-3 py-2 rounded-lg border border-border bg-primary flex items-center gap-2">
          <Calendar size={14} style={{ color: "#e6a020" }} className="flex-shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] text-secondary">Dam kuni</div>
            <div className="text-sm font-bold text-white">{stats.rest}</div>
          </div>
        </div>
        <div className="px-3 py-2 rounded-lg border border-border bg-primary flex items-center gap-2">
          <CalendarX size={14} className="text-danger flex-shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] text-secondary">Kelmadi</div>
            <div className="text-sm font-bold text-white">{stats.absent}</div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-3 text-[11px] text-secondary mb-3">
        <Info size={12} className="flex-shrink-0" />
        <span>Ishga keldi — belgi qo'ymang · 1×bosish — dam kuni · 2×bosish — kelmadi + izoh</span>
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 gap-1.5 mb-1.5">
        {WEEKDAYS_SHORT.map((w, i) => (
          <div
            key={w}
            className={`text-center text-[10px] font-semibold uppercase tracking-wider py-1 ${
              i >= 5 ? "text-danger/70" : "text-secondary"
            }`}
          >
            {w}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      {isLoading ? (
        <div className="p-6 text-center text-secondary text-sm">Yuklanmoqda...</div>
      ) : (
        <div className="grid grid-cols-7 gap-1.5">
          {cells.map((cell, idx) => {
            if (cell.day === null) {
              return <div key={`blank-${idx}`} className="aspect-square" />;
            }
            const date = `${month}-${pad(cell.day)}`;
            const schedule = days?.find((d) => d.date === date);
            const status = schedule?.status || 0;
            const bgColor = STATUS_COLORS[status];
            return (
              <button
                key={date}
                type="button"
                onClick={() => handleCellClick(cell.day!)}
                className="aspect-square rounded-lg border transition-all hover:scale-[1.03] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-accent flex flex-col items-center justify-center gap-0.5 relative group"
                style={{
                  backgroundColor: status > 0
                    ? bgColor
                    : cell.isWeekend
                      ? "rgba(124,124,154,0.08)"
                      : "var(--color-primary-bg)",
                  borderColor: status > 0
                    ? bgColor
                    : cell.isToday
                      ? "var(--color-accent, #3b5ef5)"
                      : "var(--color-border)",
                  borderWidth: cell.isToday && status === 0 ? "2px" : "1px",
                }}
                title={`${cell.day} ${monthLabel} — ${STATUS_LABELS[status]}${schedule?.note ? `\n📝 ${schedule.note}` : ""}`}
              >
                <span
                  className={`text-sm font-semibold ${
                    status > 0
                      ? "text-white"
                      : cell.isToday
                        ? "text-accent"
                        : cell.isWeekend
                          ? "text-danger"
                          : "text-white"
                  }`}
                >
                  {cell.day}
                </span>
                {schedule?.note && status === 2 && (
                  <span className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-white/80" title={schedule.note} />
                )}
              </button>
            );
          })}
        </div>
      )}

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
                <p className="text-xs text-secondary">{managerName || "Menejer"} · {noteModal.date}</p>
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
                type="button"
                onClick={clearDay}
                className="px-3 py-2 text-xs text-secondary hover:text-white transition-colors"
                title="Bu kun belgisini olib tashlash"
              >
                Belgini olib tashlash
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setNoteModal(null)}
                  className="px-4 py-2 text-sm text-secondary hover:text-white transition-colors rounded-lg"
                >
                  Bekor
                </button>
                <button
                  type="button"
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

export default ManagerAttendanceCalendar;
