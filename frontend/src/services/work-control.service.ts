/**
 * work-control.service.ts — EDIT-010/011/013 API kliyenti.
 * Sotuvchi ish vaqti (check-in/check-out), call duration va vizual statistikalar.
 */
import api from "./api";
import { ApiResponse } from "../types";

export interface WorkControlManagerRow {
  managerId: string;
  name: string;
  photoUrl?: string | null;
  role?: string | null;
  checkInAt: string | null;
  checkInTime: string | null; // "09:30"
  checkOutAt: string | null;
  checkOutTime: string | null; // "18:00"
  workMinutes: number | null;
  workHM: string | null; // "7:30"
  normMet: boolean | null;
  normMinutes: number;
  status: "absent" | "working" | "left";
  sessionCount: number;
  callDurationSec: number;
  callDurationHMS: string;
  callCount: number;
  uniqueClients: number;
  avgPerClientSec: number;
  avgPerClientStr: string;
}

export interface WorkControlTodayResponse {
  date: string;
  managers: WorkControlManagerRow[];
  normMinutes: number;
  normHM: string;
}

export interface WorkAverageRow {
  managerId: string;
  name: string;
  photoUrl?: string | null;
  role?: string | null;
  avgCheckInMinutes: number | null;
  avgCheckOutMinutes: number | null;
  avgWorkMinutes: number | null;
  avgCheckInTime: string | null;
  avgCheckOutTime: string | null;
  avgWorkHM: string | null;
  sessionCount: number;
}

export interface WorkAveragesResponse {
  managers: WorkAverageRow[];
  normMinutes: number;
}

export interface WorkSessionDTO {
  id: string;
  checkInAt: string;
  checkOutAt: string | null;
  totalMinutes: number | null;
  source: string;
  note: string | null;
}

export interface WorkDayDTO {
  date: string;
  checkInTime: string;
  checkOutTime: string | null;
  workMinutes: number;
  workHM: string;
  normMet: boolean;
  sessions: WorkSessionDTO[];
}

export interface ManagerHistoryResponse {
  manager: { id: string; name: string; photoUrl?: string | null };
  from: string;
  to: string;
  days: WorkDayDTO[];
  totalSessions: number;
  callStats: {
    managerId: string;
    totalDurationSec: number;
    totalCalls: number;
    uniqueClients: number;
    avgPerClientSec: number;
  };
  normMinutes: number;
}

export const workControlService = {
  async getToday(date?: string): Promise<WorkControlTodayResponse> {
    const query = date ? `?date=${date}` : "";
    const { data } = await api.get<ApiResponse<WorkControlTodayResponse>>(
      `/work-control/today${query}`,
    );
    return data.data;
  },

  async getAverages(opts?: {
    managerId?: string;
    from?: string;
    to?: string;
  }): Promise<WorkAveragesResponse> {
    const params = new URLSearchParams();
    if (opts?.managerId) params.set("managerId", opts.managerId);
    if (opts?.from) params.set("from", opts.from);
    if (opts?.to) params.set("to", opts.to);
    const q = params.toString();
    const { data } = await api.get<ApiResponse<WorkAveragesResponse>>(
      `/work-control/averages${q ? "?" + q : ""}`,
    );
    return data.data;
  },

  async getManagerHistory(
    managerId: string,
    from?: string,
    to?: string,
  ): Promise<ManagerHistoryResponse> {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const q = params.toString();
    const { data } = await api.get<ApiResponse<ManagerHistoryResponse>>(
      `/work-control/manager/${managerId}${q ? "?" + q : ""}`,
    );
    return data.data;
  },

  async checkIn(managerId: string, at?: string): Promise<void> {
    await api.post("/work-control/check-in", { managerId, at });
  },

  async checkOut(managerId: string, at?: string): Promise<void> {
    await api.post("/work-control/check-out", { managerId, at });
  },

  async updateSession(
    id: string,
    payload: { checkIn?: string; checkOut?: string | null; note?: string | null },
  ): Promise<void> {
    await api.put(`/work-control/session/${id}`, payload);
  },
};
