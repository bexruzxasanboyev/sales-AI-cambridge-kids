// EDIT-022/023/024 — KPI module API client.
import api from "./api";
import { ApiResponse } from "../types";

// Backend BigInt'larni string sifatida qaytaradi (JSON limitation).
// Frontend ularni number'ga konvertatsiya qilib ishlatadi (10^15 dan kam — xavfsiz).

export type KpiPeriodAlias =
  | "current-month"
  | "previous-month"
  | "current-quarter"
  | "current-year"
  | "all-time";

export interface KpiPeriod {
  start: string | null;
  end: string | null;
  label: string;
}

export interface ManagerKpi {
  managerId: string;
  managerName: string;
  managerPhotoUrl: string | null;
  totalRevenue: number;
  tierName: string | null;
  tierPercentage: number;
  kpiAmount: number;
  salesCount: number;
}

export interface KpiPlanProgress {
  planId: string | null;
  managerId: string | null;
  targetAmount: number;
  actualAmount: number;
  progressPercent: number;
  periodStart: string;
  periodEnd: string;
  periodType: "monthly" | "quarterly" | "yearly";
}

export interface KpiRule {
  id: string;
  companyId: string;
  tierName: string;
  // Backend BigInt'ni string sifatida qaytaradi. UI parseInt qiladi.
  minAmount: string;
  maxAmount: string | null;
  percentage: number;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KpiPlan {
  id: string;
  companyId: string;
  managerId: string | null;
  periodType: "monthly" | "quarterly" | "yearly";
  periodStart: string;
  periodEnd: string;
  targetAmount: string; // BigInt as string
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  manager?: { id: string; name: string; photoUrl: string | null } | null;
}

export interface MyKpiResponse {
  period: KpiPeriod;
  kpi: ManagerKpi;
  plan: KpiPlanProgress | null;
}

export interface CompanySummaryResponse {
  period: KpiPeriod;
  totalRevenue: number;
  totalKpiAmount: number;
  managers: ManagerKpi[];
  companyPlan: KpiPlanProgress | null;
}

interface PeriodQuery {
  period?: KpiPeriodAlias;
  from?: string;
  to?: string;
}

const toQuery = (params: Record<string, string | number | undefined | null>): string => {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  }
  return parts.length ? `?${parts.join("&")}` : "";
};

export const kpiService = {
  async getMy(opts: PeriodQuery = {}): Promise<MyKpiResponse> {
    const qs = toQuery({ period: opts.period, from: opts.from, to: opts.to });
    const { data } = await api.get<ApiResponse<MyKpiResponse>>(`/kpi/my${qs}`);
    return data.data;
  },

  async getManager(managerId: string, opts: PeriodQuery = {}): Promise<MyKpiResponse> {
    const qs = toQuery({ period: opts.period, from: opts.from, to: opts.to });
    const { data } = await api.get<ApiResponse<MyKpiResponse>>(
      `/kpi/manager/${managerId}${qs}`,
    );
    return data.data;
  },

  async getCompanySummary(opts: PeriodQuery = {}): Promise<CompanySummaryResponse> {
    const qs = toQuery({ period: opts.period, from: opts.from, to: opts.to });
    const { data } = await api.get<ApiResponse<CompanySummaryResponse>>(
      `/kpi/company-summary${qs}`,
    );
    return data.data;
  },

  async getRules(): Promise<KpiRule[]> {
    const { data } = await api.get<ApiResponse<KpiRule[]>>("/kpi/rules");
    return data.data;
  },

  async setRules(rules: Array<{
    tierName: string;
    minAmount: string | number;
    maxAmount: string | number | null;
    percentage: number;
    sortOrder?: number;
    isActive?: boolean;
  }>): Promise<KpiRule[]> {
    const { data } = await api.put<ApiResponse<KpiRule[]>>("/kpi/rules", { rules });
    return data.data;
  },

  async seedDefaultRules(): Promise<KpiRule[]> {
    const { data } = await api.post<ApiResponse<KpiRule[]>>("/kpi/rules/seed-defaults");
    return data.data;
  },

  async getPlans(activeOnly = false): Promise<KpiPlan[]> {
    const qs = toQuery({ activeOnly: activeOnly ? "1" : undefined });
    const { data } = await api.get<ApiResponse<KpiPlan[]>>(`/kpi/plans${qs}`);
    return data.data;
  },

  async createPlan(input: {
    managerId?: string | null;
    periodType: "monthly" | "quarterly" | "yearly";
    periodStart: string; // ISO
    periodEnd: string; // ISO
    targetAmount: string | number;
  }): Promise<KpiPlan> {
    const { data } = await api.post<ApiResponse<KpiPlan>>("/kpi/plans", input);
    return data.data;
  },

  async updatePlan(id: string, input: Partial<{
    periodType: "monthly" | "quarterly" | "yearly";
    periodStart: string;
    periodEnd: string;
    targetAmount: string | number;
    isActive: boolean;
    managerId: string | null;
  }>): Promise<KpiPlan> {
    const { data } = await api.put<ApiResponse<KpiPlan>>(`/kpi/plans/${id}`, input);
    return data.data;
  },

  async deletePlan(id: string): Promise<{ message: string }> {
    const { data } = await api.delete<ApiResponse<{ message: string }>>(`/kpi/plans/${id}`);
    return data.data;
  },

  async getPlanProgress(opts: {
    managerId?: string | null;
    period?: KpiPeriodAlias;
    from?: string;
    to?: string;
  } = {}): Promise<KpiPlanProgress | null> {
    const qs = toQuery({
      managerId: opts.managerId ?? undefined,
      period: opts.period,
      from: opts.from,
      to: opts.to,
    });
    const { data } = await api.get<ApiResponse<KpiPlanProgress | null>>(
      `/kpi/plan-progress${qs}`,
    );
    return data.data;
  },
};
