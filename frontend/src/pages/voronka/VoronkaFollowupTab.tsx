// EDIT-028 — Voronka: Followup tasklari tab
//
// "Ishlanayotgan 1353 lid" uchun followup tracker — kim qachon qayta qo'ng'iroq
// qilishi kerak. Sortable: due date / overdue / lead heat.
//
// Sotuvchi (manager rol) faqat o'z tasklarini ko'radi. Admin/ROP managerId
// filteri bilan barchasini ko'rishi mumkin.

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  followupService,
  FollowupTask,
} from "../../services/followup.service";
import { SkeletonCardGrid } from "../../components/ui/Skeleton";
import Badge from "../../components/ui/Badge";
import {
  ClipboardList,
  Phone,
  Calendar,
  AlertTriangle,
  Clock,
  Thermometer,
  ChevronRight,
} from "lucide-react";

type StatusFilter = "all" | "overdue" | "today" | "upcoming";
type SortBy = "dueDate" | "daysOverdue" | "leadHeatScore";

interface Props {
  managerId?: string;
}

const formatDate = (s: string | null) => {
  if (!s) return "—";
  const d = new Date(s);
  return d.toLocaleDateString("uz-UZ", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const priorityBadge = (p: "high" | "medium" | "low") => {
  if (p === "high")
    return (
      <Badge variant="danger" size="sm">
        Yuqori
      </Badge>
    );
  if (p === "medium")
    return (
      <Badge variant="warning" size="sm">
        O'rta
      </Badge>
    );
  return (
    <Badge variant="default" size="sm">
      Past
    </Badge>
  );
};

const VoronkaFollowupTab: React.FC<Props> = ({ managerId }) => {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortBy>("dueDate");

  const { data, isLoading, error } = useQuery({
    queryKey: ["followup-tasks", managerId, status, sortBy],
    queryFn: () =>
      followupService.list({
        managerId,
        status,
        sortBy,
        limit: 500,
      }),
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

  const tasks: FollowupTask[] = data?.tasks || [];
  const total = data?.total || 0;
  const overdueCount = data?.overdue || 0;
  const todayCount = data?.today || 0;

  const statusButtons: Array<{ key: StatusFilter; label: string; count?: number }> = [
    { key: "all", label: "Barcha", count: total },
    { key: "overdue", label: "Kechikkan", count: overdueCount },
    { key: "today", label: "Bugun", count: todayCount },
    { key: "upcoming", label: "Kelajak" },
  ];

  return (
    <div className="space-y-4">
      {/* Sammary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs text-secondary mb-1">Jami task</p>
          <p className="text-2xl font-bold text-white">{total.toLocaleString()}</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-1 mb-1">
            <AlertTriangle size={12} className="text-red-400" />
            <p className="text-xs text-secondary">Kechikkan</p>
          </div>
          <p className="text-2xl font-bold text-red-400">
            {overdueCount.toLocaleString()}
          </p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-1 mb-1">
            <Clock size={12} className="text-yellow-400" />
            <p className="text-xs text-secondary">Bugun</p>
          </div>
          <p className="text-2xl font-bold text-yellow-400">
            {todayCount.toLocaleString()}
          </p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs text-secondary mb-1">Kelajak</p>
          <p className="text-2xl font-bold text-white">
            {Math.max(0, total - overdueCount - todayCount).toLocaleString()}
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          {statusButtons.map((sb) => (
            <button
              key={sb.key}
              onClick={() => setStatus(sb.key)}
              className={`px-3 py-1.5 text-sm font-medium rounded-xl transition-colors ${
                status === sb.key
                  ? "bg-accent/10 text-accent border border-accent/20"
                  : "bg-card border border-border text-secondary hover:text-white"
              }`}
            >
              {sb.label}
              {sb.count !== undefined && (
                <span className="ml-1.5 text-xs opacity-70">({sb.count})</span>
              )}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-secondary">Tartiblash:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
            className="bg-card border border-border rounded-lg px-2 py-1 text-xs text-white"
          >
            <option value="dueDate">Sana bo'yicha</option>
            <option value="daysOverdue">Kechikishi</option>
            <option value="leadHeatScore">Lid issiqligi</option>
          </select>
        </div>
      </div>

      {/* Task list */}
      {tasks.length === 0 ? (
        <div className="flex items-center justify-center h-[30vh]">
          <div className="text-center">
            <ClipboardList size={48} className="text-secondary mx-auto mb-4" />
            <p className="text-white text-lg mb-2">Tasklar yo'q</p>
            <p className="text-secondary text-sm">
              Ushbu filtrlar bo'yicha qayta qo'ng'iroq kerak bo'lgan lid topilmadi
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-4 text-xs text-secondary font-medium uppercase">
                    Lid / Telefon
                  </th>
                  <th className="text-left py-3 px-4 text-xs text-secondary font-medium uppercase">
                    Sotuvchi
                  </th>
                  <th className="text-left py-3 px-4 text-xs text-secondary font-medium uppercase">
                    Sabab
                  </th>
                  <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">
                    Deadline
                  </th>
                  <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">
                    Heat
                  </th>
                  <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">
                    Prioritet
                  </th>
                  <th className="text-right py-3 px-4 text-xs text-secondary font-medium uppercase"></th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr
                    key={t.audioFileId}
                    className={`border-b border-border/50 hover:bg-primary/30 transition-colors ${
                      t.isOverdue ? "bg-red-500/5" : ""
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Phone size={14} className="text-secondary" />
                        <span className="text-sm text-white font-medium">
                          {t.clientPhone || "—"}
                        </span>
                        {t.leadId && (
                          <span className="text-xs text-secondary">#{t.leadId}</span>
                        )}
                      </div>
                      {t.pipelineName && (
                        <p className="text-xs text-secondary mt-1">
                          {t.pipelineName}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-sm text-secondary">
                      {t.managerName || "—"}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-sm text-white">{t.followupReasonLabel}</p>
                      {t.followupPhrase && (
                        <p className="text-xs text-secondary mt-1 max-w-xs truncate">
                          "{t.followupPhrase}"
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex flex-col items-center">
                        <div className="flex items-center gap-1">
                          <Calendar
                            size={12}
                            className={t.isOverdue ? "text-red-400" : "text-secondary"}
                          />
                          <span
                            className={`text-sm ${
                              t.isOverdue ? "text-red-400 font-medium" : "text-white"
                            }`}
                          >
                            {formatDate(t.followupDeadline)}
                          </span>
                        </div>
                        {t.isOverdue && (
                          <span className="text-xs text-red-400 mt-0.5">
                            {Math.abs(t.daysUntilDue)} kun kech
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {t.leadHeatScore !== null ? (
                        <div className="flex items-center justify-center gap-1">
                          <Thermometer
                            size={12}
                            className={
                              t.leadHeatScore >= 60
                                ? "text-orange-400"
                                : t.leadHeatScore >= 30
                                ? "text-yellow-400"
                                : "text-blue-400"
                            }
                          />
                          <span className="text-sm text-white">
                            {t.leadHeatScore}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-secondary">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {priorityBadge(t.priority)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {t.leadId ? (
                        <Link
                          to={`/leads/${t.leadId}`}
                          className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                        >
                          Journey
                          <ChevronRight size={12} />
                        </Link>
                      ) : (
                        <Link
                          to={`/audio/${t.audioFileId}`}
                          className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                        >
                          Audio
                          <ChevronRight size={12} />
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default VoronkaFollowupTab;
