import api from "./api";
import { ApiResponse, Company } from "../types";

interface ProfileData extends Company {
  email?: string;
  usedMinutesToday: number;
  managersCount: number;
  activeManagers: number;
  inactiveManagers: number;
  voronkaCount?: number;
  totalAudioFiles?: number;
  totalAudioDuration?: number;
  analyzedAudioFiles?: number;
  analyzedAudioDuration?: number;
  excludedPipelines?: string[];
  courseInfo?: string;
}

interface NotificationSettings {
  telegramEnabled: boolean;
  sendEachAnalysis: boolean;
  dailySummaryEnabled: boolean;
}

export const profileService = {
  async getProfile(): Promise<ProfileData> {
    const { data } = await api.get<ApiResponse<ProfileData>>("/profile");
    return data.data;
  },

  async updateProfile(payload: {
    name?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    courseInfo?: string;
  }): Promise<Company> {
    const { data } = await api.put<ApiResponse<Company>>("/profile", payload);
    return data.data;
  },

  async updateNotifications(payload: NotificationSettings): Promise<NotificationSettings> {
    const { data } = await api.put<ApiResponse<NotificationSettings>>(
      "/profile/notifications",
      payload
    );
    return data.data;
  },

  async connectTelegram(): Promise<{ link: string }> {
    const { data } = await api.post<ApiResponse<{ link: string }>>(
      "/profile/telegram/connect"
    );
    return data.data;
  },

  async disconnectTelegram(): Promise<void> {
    await api.delete("/profile/telegram/disconnect");
  },

  async updateExcludedPipelines(excludedPipelines: string[]): Promise<{ excludedPipelines: string[] }> {
    const { data } = await api.put<ApiResponse<{ excludedPipelines: string[] }>>(
      "/profile/excluded-pipelines",
      { excludedPipelines }
    );
    return data.data;
  },

  async changePassword(password: string): Promise<void> {
    await api.put("/profile/password", { password });
  },

  uploadDocument: async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const res = await api.post("/profile/documents", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data.data;
  },

  listDocuments: async () => {
    const res = await api.get("/profile/documents");
    return res.data.data as Array<{
      id: string;
      filename: string;
      fileType: string;
      size: number;
      createdAt: string;
      content: string;
      reportStatus?: "pending" | "done" | "error";
      summary?: string | null;
    }>;
  },

  deleteDocument: async (id: string) => {
    await api.delete(`/profile/documents/${id}`);
  },

  getDocumentDetail: async (id: string) => {
    const res = await api.get(`/profile/documents/${id}`);
    return res.data.data as {
      id: string;
      filename: string;
      fileType: string;
      size: number;
      createdAt: string;
      summary?: string | null;
      topics?: string[] | null;
      keyPoints?: string[] | null;
      applications?: string[] | null;
      conclusion?: string | null;
      reportStatus?: string;
      content: string;
      contentLength: number;
    };
  },

  regenerateDocumentReport: async (id: string) => {
    await api.post(`/profile/documents/${id}/regenerate-report`);
  },

  uploadYoutube: async (url: string, title?: string) => {
    const res = await api.post("/profile/documents/youtube", { url, title });
    return res.data.data;
  },

  uploadVideo: async (file: File, onProgress?: (pct: number) => void) => {
    const formData = new FormData();
    formData.append("file", file);
    const res = await api.post("/profile/documents/video", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 30 * 60 * 1000,
      onUploadProgress: (e) => {
        if (e.total && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
      },
    });
    return res.data.data;
  },
};
