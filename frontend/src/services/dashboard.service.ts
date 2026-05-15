import api from "./api";
import { ApiResponse, DashboardStats, FunnelLeakage } from "../types";

interface DashboardFilters {
  period?: string;
  managerId?: string;
  managerIds?: string;
  pipelines?: string;
  sourceIds?: string;
  dateFrom?: string;
  dateTo?: string;
  category?: string;
  pipeline?: string;
}

interface CriteriaGroup {
  team: Record<string, number>;
  managers: Record<string, Record<string, number>>;
}

interface CriteriaData {
  sotuv: CriteriaGroup;
  qayta: CriteriaGroup;
}

interface ErrorItem {
  type: string;
  description: string;
  timestamp: string;
  managerName: string;
  audioFileId: string;
}

interface ErrorSummaryEntry {
  type: string;
  count: number;
  percent: number;
  items: ErrorItem[];
}

interface ManagerErrorSummary {
  managerName: string;
  total: number;
  types: ErrorSummaryEntry[];
}

interface ErrorData {
  total: number;
  summary: ErrorSummaryEntry[];
  managerSummary: ManagerErrorSummary[];
}

interface ObjectionData {
  type: string;
  count: number;
  percent: number;
}

interface WinLossData {
  wins: Record<string, Array<{ description: string; timestamp: string; audioFileId: string }>>;
  losses: Record<string, Array<{ description: string; timestamp: string; audioFileId: string }>>;
  totalWins?: number;
  totalLosses?: number;
}

interface CallsTrendData {
  date: string;
  count?: number;
  analyzed?: number;
  synced?: number;
}

interface SpeechRatioData {
  team: { manager: number; client: number };
  managers: Array<{ name: string; manager: number; client: number }>;
}

interface CategoryStatsData {
  total: number;
  categories: Array<{ name: string; count: number }>;
}

interface SalesStatsData {
  total: number;
  managers: Array<{ name: string; count: number; percent: number }>;
}

interface SalesTrendData {
  date: string;
  count: number;
  cumulative: number;
}

// EDIT-001 + EDIT-003 — 2-darajali tuzilma + Sotuv tsikli
export interface DashboardOverallBlock {
  totalLeadCount: number;       // davrdagi umumiy lid
  totalConversion: number;      // sotuv / chek tekshirildi × 100
  totalSales: number;           // chek tekshirildidan o'tib sotilganlar
  totalRevenue: number;         // umumiy tushum
  avgCheck: number;             // bitta sotuvdagi o'rtacha summa
}

export interface DashboardQualifiedBlock {
  qualifiedLeadCount: number;   // sifatli lid (chek tekshirildi etapidan o'tgan)
  qualifiedConversion: number;  // to'liq to'lov / sifatli lid × 100
  fullPaymentCount: number;     // to'liq to'lov soni
  fullPaymentRevenue: number;   // to'liq to'lov summasi
  partialPaymentCount: number;  // qisman to'lov soni
}

export interface DashboardCycle {
  avgDays: number;              // median kun (typical cycle)
  medianDays: number;
  trimmedAvgDays: number;
  rawAvgDays: number;
  minDays: number;
  maxDays: number;
  sampleCount: number;
}

// EDIT-027 — Dashboard'da sotuvchilar bugungi ish vaqti
export interface ManagerWorkStatus {
  managerId: string;
  name: string;
  photoUrl?: string | null;
  role?: string | null;
  checkIn: string | null;       // "09:30" — bugun keldi
  checkOut: string | null;      // "18:00" — bugun ketdi
  status: "absent" | "working" | "left";
  totalMinutesToday: number;    // jami minut (real-time agar working)
  totalWorkHM: string | null;   // "8:30" — formatlangan
  normMinutes: number;          // norma — odatda 450 (7:30)
  normMet: boolean | null;      // norma bajarilganmi (faqat left holatida)
  callsToday: number;
}

export interface DashboardOverview {
  period: { key: string; from: string | null; to: string | null };
  overall: DashboardOverallBlock;
  qualified: DashboardQualifiedBlock;
  cycle: DashboardCycle;
  managerWorkStatus: ManagerWorkStatus[]; // EDIT-027
}

interface OverviewFilters {
  period?: string;
  dateFrom?: string;
  dateTo?: string;
  pipelineIds?: string;
  managerIds?: string;
  sourceIds?: string;
}

const buildParams = (filters: DashboardFilters): string => {
  const params = new URLSearchParams();
  if (filters.period) params.append("period", filters.period);
  if (filters.managerId) params.append("managerId", filters.managerId);
  if (filters.dateFrom) params.append("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.append("dateTo", filters.dateTo);
  if (filters.category) params.append("category", filters.category);
  if (filters.pipeline) params.append("pipeline", filters.pipeline);
  return params.toString();
};

export const dashboardService = {
  async getStats(filters: DashboardFilters = {}): Promise<DashboardStats> {
    const { data } = await api.get<ApiResponse<DashboardStats>>(
      `/dashboard/stats?${buildParams(filters)}`
    );
    return data.data;
  },

  async getCriteria(filters: DashboardFilters = {}): Promise<CriteriaData> {
    const { data } = await api.get<ApiResponse<CriteriaData>>(
      `/dashboard/criteria?${buildParams(filters)}`
    );
    return data.data;
  },

  async getErrors(filters: DashboardFilters = {}): Promise<ErrorData> {
    const { data } = await api.get<ApiResponse<ErrorData>>(
      `/dashboard/errors?${buildParams(filters)}`
    );
    return data.data;
  },

  async getObjections(filters: DashboardFilters = {}): Promise<ObjectionData[]> {
    const { data } = await api.get<ApiResponse<ObjectionData[]>>(
      `/dashboard/objections?${buildParams(filters)}`
    );
    return data.data;
  },

  async getWinLoss(filters: DashboardFilters = {}): Promise<WinLossData> {
    const { data } = await api.get<ApiResponse<WinLossData>>(
      `/dashboard/win-loss?${buildParams(filters)}`
    );
    return data.data;
  },

  async getCallsTrend(filters: DashboardFilters = {}): Promise<CallsTrendData[]> {
    const { data } = await api.get<ApiResponse<CallsTrendData[]>>(
      `/dashboard/calls-trend?${buildParams(filters)}`
    );
    return data.data;
  },

  async getSpeechRatio(filters: DashboardFilters = {}): Promise<SpeechRatioData> {
    const { data } = await api.get<ApiResponse<SpeechRatioData>>(
      `/dashboard/speech-ratio?${buildParams(filters)}`
    );
    return data.data;
  },

  async getManagerDurations(filters: DashboardFilters = {}): Promise<Array<{ name: string; avgDuration: number; totalDuration: number; callsCount: number }>> {
    const { data } = await api.get<ApiResponse<Array<{ name: string; avgDuration: number; totalDuration: number; callsCount: number }>>>(
      `/dashboard/manager-durations?${buildParams(filters)}`
    );
    return data.data;
  },

  async getCategoryStats(filters: DashboardFilters = {}): Promise<CategoryStatsData> {
    const { data } = await api.get<ApiResponse<CategoryStatsData>>(
      `/dashboard/category-stats?${buildParams(filters)}`
    );
    return data.data;
  },

  async getSalesStats(filters: DashboardFilters = {}): Promise<SalesStatsData> {
    const { data } = await api.get<ApiResponse<SalesStatsData>>(
      `/dashboard/sales-stats?${buildParams(filters)}`
    );
    return data.data;
  },

  async getSalesTrend(filters: DashboardFilters = {}): Promise<SalesTrendData[]> {
    const { data } = await api.get<ApiResponse<SalesTrendData[]>>(
      `/dashboard/sales-trend?${buildParams(filters)}`
    );
    return data.data;
  },

  async getFunnelLeakage(days = 30): Promise<FunnelLeakage> {
    const { data } = await api.get<ApiResponse<FunnelLeakage>>(
      `/funnel/leakage?days=${days}`
    );
    return data.data;
  },

  // EDIT-001 + EDIT-003 — Dashboard 2-darajali umumiy/sifatli + sotuv tsikli
  async getOverview(filters: OverviewFilters = {}): Promise<DashboardOverview> {
    const params = new URLSearchParams();
    if (filters.period) params.append("period", filters.period);
    if (filters.dateFrom) params.append("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.append("dateTo", filters.dateTo);
    if (filters.pipelineIds) params.append("pipelineIds", filters.pipelineIds);
    if (filters.managerIds) params.append("managerIds", filters.managerIds);
    if (filters.sourceIds) params.append("sourceIds", filters.sourceIds);
    const { data } = await api.get<ApiResponse<DashboardOverview>>(
      `/dashboard/overview?${params.toString()}`,
    );
    return data.data;
  },
};

export type { CriteriaData, CriteriaGroup, ErrorData, ErrorItem, ErrorSummaryEntry, ManagerErrorSummary, ObjectionData, WinLossData, CallsTrendData, SpeechRatioData, CategoryStatsData, SalesStatsData, SalesTrendData, DashboardFilters };
