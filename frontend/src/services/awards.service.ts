import api from "./api";
import { ApiResponse, WeeklyAwardDefinition, WeeklyAwardsResponse } from "../types";

export const awardsService = {
  async getDefinitions(): Promise<{ definitions: WeeklyAwardDefinition[] }> {
    const { data } = await api.get<ApiResponse<{ definitions: WeeklyAwardDefinition[] }>>(
      "/awards/definitions",
    );
    return data.data;
  },

  async getWeekly(weekStart?: string): Promise<WeeklyAwardsResponse> {
    const params = new URLSearchParams();
    if (weekStart) params.append("weekStart", weekStart);
    const { data } = await api.get<ApiResponse<WeeklyAwardsResponse>>(
      `/awards?${params.toString()}`,
    );
    return data.data;
  },

  async announce(weekStart?: string): Promise<{ weekStart: string; sent: boolean }> {
    const params = new URLSearchParams();
    if (weekStart) params.append("weekStart", weekStart);
    const { data } = await api.post<ApiResponse<{ weekStart: string; sent: boolean }>>(
      `/awards/announce?${params.toString()}`,
    );
    return data.data;
  },
};
