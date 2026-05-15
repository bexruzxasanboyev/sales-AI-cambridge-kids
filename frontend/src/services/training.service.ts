import api from "./api";
import { ApiResponse, TrainingSession, TrainingStatsItem, TrainingStatus } from "../types";

export interface ListTrainingParams {
  managerId?: string;
  status?: TrainingStatus | string;
  limit?: number;
}

export interface CreateTrainingPayload {
  managerId?: string;
  scenarioName: string;
  scenarioCode?: string;
  audioId?: string;
  brief?: string;
  status?: TrainingStatus;
}

export interface UpdateTrainingPayload {
  feedback?: string;
  score?: number;
  audioId?: string;
  brief?: string;
  scenarioName?: string;
  status?: TrainingStatus;
}

export const trainingService = {
  async listSessions(params: ListTrainingParams = {}): Promise<TrainingSession[]> {
    const { data } = await api.get<ApiResponse<TrainingSession[]>>("/training/sessions", { params });
    return data.data;
  },

  async getSession(id: string): Promise<TrainingSession> {
    const { data } = await api.get<ApiResponse<TrainingSession>>(`/training/sessions/${id}`);
    return data.data;
  },

  async createSession(payload: CreateTrainingPayload): Promise<TrainingSession> {
    const { data } = await api.post<ApiResponse<TrainingSession>>("/training/sessions", payload);
    return data.data;
  },

  async updateSession(id: string, payload: UpdateTrainingPayload): Promise<TrainingSession> {
    const { data } = await api.patch<ApiResponse<TrainingSession>>(`/training/sessions/${id}`, payload);
    return data.data;
  },

  async completeSession(
    id: string,
    payload: { feedback?: string; score?: number } = {}
  ): Promise<TrainingSession> {
    const { data } = await api.post<ApiResponse<TrainingSession>>(
      `/training/sessions/${id}/complete`,
      payload
    );
    return data.data;
  },

  async deleteSession(id: string): Promise<void> {
    await api.delete(`/training/sessions/${id}`);
  },

  async stats(): Promise<TrainingStatsItem[]> {
    const { data } = await api.get<ApiResponse<TrainingStatsItem[]>>("/training/stats");
    return data.data;
  },
};
