// EDIT-014 — Jarima (kech qolish/kelmaslik) service
import api from "./api";
import { ApiResponse } from "../types";

export interface JarimaRule {
  id: string;
  companyId: string;
  delayThresholdMin: number;
  ratePerMin: number;
  absenceFee: number | null;
  workStartTime: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface JarimaRecord {
  id: string;
  managerId: string;
  managerName?: string;
  managerPhotoUrl?: string | null;
  date?: string;
  delayMin: number | null;
  amount: number;
  reason: string | null;
  paid: boolean;
  paidAt: string | null;
  createdAt?: string;
}

export interface JarimaListResponse {
  date: string;
  totalAmount: number;
  totalUnpaid: number;
  records: JarimaRecord[];
}

export interface ManagerHistoryResponse {
  manager: { id: string; name: string; photoUrl: string | null };
  days: number;
  totalAmount: number;
  totalPaid: number;
  totalUnpaid: number;
  absentDays: number;
  records: JarimaRecord[];
}

export const jarimaService = {
  async getToday(): Promise<JarimaListResponse> {
    const { data } = await api.get<ApiResponse<JarimaListResponse>>("/jarima/today");
    return data.data;
  },

  async getByDate(date: string): Promise<JarimaListResponse> {
    const { data } = await api.get<ApiResponse<JarimaListResponse>>(`/jarima/by-date?date=${date}`);
    return data.data;
  },

  async getManagerHistory(managerId: string, days = 30): Promise<ManagerHistoryResponse> {
    const { data } = await api.get<ApiResponse<ManagerHistoryResponse>>(
      `/jarima/manager/${managerId}?days=${days}`,
    );
    return data.data;
  },

  async getRules(): Promise<JarimaRule | null> {
    const { data } = await api.get<ApiResponse<JarimaRule | null>>("/jarima/rules");
    return data.data;
  },

  async saveRules(rule: Partial<JarimaRule>): Promise<JarimaRule> {
    const { data } = await api.put<ApiResponse<JarimaRule>>("/jarima/rules", rule);
    return data.data;
  },

  async markPaid(id: string, paid: boolean): Promise<JarimaRecord> {
    const { data } = await api.post<ApiResponse<JarimaRecord>>(`/jarima/mark-paid/${id}`, { paid });
    return data.data;
  },

  async recompute(date?: string): Promise<{ processed: number; date: string }> {
    const { data } = await api.post<ApiResponse<{ processed: number; date: string }>>(
      "/jarima/recompute",
      date ? { date } : {},
    );
    return data.data;
  },
};
