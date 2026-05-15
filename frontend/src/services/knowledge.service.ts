import api from "./api";
import {
  ApiResponse,
  ObjectionLibrary,
  SmartTracker,
  KnowledgeArticle,
  KnowledgeArticleListItem,
  KnowledgeCategory,
} from "../types";

export interface ListArticlesParams {
  category?: KnowledgeCategory | string;
  published?: "1" | "0";
  q?: string;
  limit?: number;
}

export interface CreateArticlePayload {
  title: string;
  category: KnowledgeCategory | string;
  content: string;
  tags?: string[];
  isPublished?: boolean;
  sourceAudioId?: string;
}

export interface UpdateArticlePayload {
  title?: string;
  category?: KnowledgeCategory | string;
  content?: string;
  tags?: string[];
  isPublished?: boolean;
}

export const knowledgeService = {
  // Objection library
  async getObjections(): Promise<{ library: ObjectionLibrary | null; updatedAt: string | null }> {
    const { data } = await api.get<ApiResponse<{ library: ObjectionLibrary | null; updatedAt: string | null }>>(
      "/knowledge/objections"
    );
    return data.data;
  },

  async refreshObjections(): Promise<void> {
    await api.post("/knowledge/objections/refresh");
  },

  // Smart Trackers
  async getTrackers(): Promise<{ trackers: SmartTracker[] }> {
    const { data } = await api.get<ApiResponse<{ trackers: SmartTracker[] }>>("/knowledge/trackers");
    return data.data;
  },

  async createTracker(payload: { name: string; description: string }): Promise<SmartTracker> {
    const { data } = await api.post<ApiResponse<SmartTracker>>("/knowledge/trackers", payload);
    return data.data;
  },

  async deleteTracker(id: string): Promise<void> {
    await api.delete(`/knowledge/trackers/${id}`);
  },

  // Articles (EDIT-037)
  async listArticles(params: ListArticlesParams = {}): Promise<KnowledgeArticleListItem[]> {
    const { data } = await api.get<ApiResponse<KnowledgeArticleListItem[]>>("/knowledge/articles", {
      params,
    });
    return data.data;
  },

  async getArticle(id: string): Promise<KnowledgeArticle> {
    const { data } = await api.get<ApiResponse<KnowledgeArticle>>(`/knowledge/articles/${id}`);
    return data.data;
  },

  async createArticle(payload: CreateArticlePayload): Promise<KnowledgeArticle> {
    const { data } = await api.post<ApiResponse<KnowledgeArticle>>("/knowledge/articles", payload);
    return data.data;
  },

  async updateArticle(id: string, payload: UpdateArticlePayload): Promise<KnowledgeArticle> {
    const { data } = await api.patch<ApiResponse<KnowledgeArticle>>(`/knowledge/articles/${id}`, payload);
    return data.data;
  },

  async deleteArticle(id: string): Promise<void> {
    await api.delete(`/knowledge/articles/${id}`);
  },

  async createArticleFromAudit(payload: {
    audioId: string;
    title?: string;
    summary?: string;
    tags?: string[];
    category?: KnowledgeCategory | string;
  }): Promise<KnowledgeArticle> {
    const { data } = await api.post<ApiResponse<KnowledgeArticle>>("/knowledge/articles/from-audit", payload);
    return data.data;
  },
};
