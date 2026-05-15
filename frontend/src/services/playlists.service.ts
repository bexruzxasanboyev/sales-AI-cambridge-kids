import api from "./api";
import {
  ApiResponse,
  PlaylistDefinition,
  PlaylistItem,
  WeeklyPlaylistDefinition,
  WeeklyPlaylistsResponse,
  WeeklyPlaylistItem,
} from "../types";

export const playlistsService = {
  // ─── Real-time playlist'lar (B3-6) ────────────────────────────────────
  async getDefinitions(): Promise<{ playlists: PlaylistDefinition[] }> {
    const { data } = await api.get<ApiResponse<{ playlists: PlaylistDefinition[] }>>("/playlists");
    return data.data;
  },

  async getItems(key: string, managerId?: string, limit = 30): Promise<{ key: string; items: PlaylistItem[]; total: number }> {
    const params = new URLSearchParams();
    if (managerId) params.append("managerId", managerId);
    params.append("limit", String(limit));
    const { data } = await api.get<ApiResponse<{ key: string; items: PlaylistItem[]; total: number }>>(
      `/playlists/${key}?${params.toString()}`
    );
    return data.data;
  },

  // ─── EDIT-033 — Haftalik snapshot playlist'lar ────────────────────────
  async getWeeklyDefinitions(): Promise<{ definitions: WeeklyPlaylistDefinition[] }> {
    const { data } = await api.get<ApiResponse<{ definitions: WeeklyPlaylistDefinition[] }>>(
      "/playlists/weekly/definitions",
    );
    return data.data;
  },

  async getWeeklyPlaylists(weekStart?: string): Promise<WeeklyPlaylistsResponse> {
    const params = new URLSearchParams();
    if (weekStart) params.append("weekStart", weekStart);
    const { data } = await api.get<ApiResponse<WeeklyPlaylistsResponse>>(
      `/playlists/weekly?${params.toString()}`,
    );
    return data.data;
  },

  async getWeeklyPlaylistAudios(id: string): Promise<{
    id: string;
    category: string;
    rationale: string | null;
    meta: Record<string, unknown> | null;
    items: WeeklyPlaylistItem[];
  }> {
    const { data } = await api.get<
      ApiResponse<{
        id: string;
        category: string;
        rationale: string | null;
        meta: Record<string, unknown> | null;
        items: WeeklyPlaylistItem[];
      }>
    >(`/playlists/weekly/${id}/audios`);
    return data.data;
  },

  async regenerateWeekly(weekStart?: string): Promise<{ weekStart: string; playlists: unknown[]; awardsCount: number }> {
    const params = new URLSearchParams();
    if (weekStart) params.append("weekStart", weekStart);
    const { data } = await api.post<
      ApiResponse<{ weekStart: string; playlists: unknown[]; awardsCount: number }>
    >(`/playlists/weekly/regenerate?${params.toString()}`);
    return data.data;
  },
};
