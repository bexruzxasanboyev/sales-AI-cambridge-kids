import api from "./api";

export interface PipelineStats {
  name: string;
  totalCalls: number;
  analyzedCalls: number;
  sotuv: number;
  birinchiQongiroq: number;
  qayta: number;
  boshqa: number;
  avgScore: number;
  conversionRate: number;
  isArchived: boolean;
}

export interface VoronkaFilters {
  period?: string;
  dateFrom?: string;
  dateTo?: string;
  managerId?: string;
  sourceIds?: string;
}

export const voronkaService = {
  async getAll(
    showArchived?: boolean,
    filters?: VoronkaFilters,
  ): Promise<PipelineStats[]> {
    const params = new URLSearchParams();
    if (showArchived) params.set("showArchived", "true");
    if (filters?.period) params.set("period", filters.period);
    if (filters?.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters?.dateTo) params.set("dateTo", filters.dateTo);
    if (filters?.managerId && filters.managerId !== "all")
      params.set("managerId", filters.managerId);
    if (filters?.sourceIds) params.set("sourceIds", filters.sourceIds);
    const qs = params.toString();
    const { data } = await api.get(`/voronka${qs ? "?" + qs : ""}`);
    return data.data;
  },
  async getDetail(name: string): Promise<any> {
    const { data } = await api.get(`/voronka/${encodeURIComponent(name)}`);
    return data.data;
  },
  async getCriteria(name: string, filters?: any): Promise<any> {
    const params = new URLSearchParams(filters || {}).toString();
    const { data } = await api.get(`/voronka/${encodeURIComponent(name)}/criteria?${params}`);
    return data.data;
  },
  async getErrors(name: string, filters?: any): Promise<any> {
    const params = new URLSearchParams(filters || {}).toString();
    const { data } = await api.get(`/voronka/${encodeURIComponent(name)}/errors?${params}`);
    return data.data;
  },
  async toggleArchive(name: string): Promise<{ name: string; isArchived: boolean }> {
    const { data } = await api.put(`/voronka/${encodeURIComponent(name)}/archive`);
    return data.data;
  },
  // EDIT-025 — Manba bo'yicha aggregate (Zapravkasi, Instagram, Webinar, ...)
  async getBySource(filters?: VoronkaFilters & { pipelineName?: string }): Promise<{
    sources: SourceAggregate[];
  }> {
    const params = new URLSearchParams();
    if (filters?.period) params.set("period", filters.period);
    if (filters?.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters?.dateTo) params.set("dateTo", filters.dateTo);
    if (filters?.managerId && filters.managerId !== "all")
      params.set("managerId", filters.managerId);
    if (filters?.pipelineName) params.set("pipelineName", filters.pipelineName);
    const qs = params.toString();
    const { data } = await api.get(`/voronka/by-source${qs ? "?" + qs : ""}`);
    return data.data;
  },
  // EDIT-028 — Etap-by-etap yo'qotish statistikasi
  async getDropoff(
    name: string,
    filters?: VoronkaFilters,
  ): Promise<{
    totalLeads: number;
    totalWon: number;
    totalLost: number;
    stages: Array<{ stage: string; count: number; won: number; lost: number; winRate: number }>;
  }> {
    const params = new URLSearchParams();
    if (filters?.period) params.set("period", filters.period);
    if (filters?.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters?.dateTo) params.set("dateTo", filters.dateTo);
    if (filters?.managerId && filters.managerId !== "all")
      params.set("managerId", filters.managerId);
    const qs = params.toString();
    const { data } = await api.get(
      `/voronka/${encodeURIComponent(name)}/dropoff${qs ? "?" + qs : ""}`,
    );
    return data.data;
  },
};

export interface SourceAggregate {
  sourceId: string;
  sourceName: string;
  totalCalls: number;
  analyzedCalls: number;
  uniqueLeads: number;
  sotuv: number;
  saleAmount: number;
  conversionRate: number;
  avgScore: number;
  topPipeline: string | null;
  topManager: string | null;
  lostCount: number;
}
