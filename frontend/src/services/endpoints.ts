import { apiClient } from "./api";
import type {
  AuditEventItem,
  Category,
  CategoryDistributionItem,
  ClassifyResponse,
  DashboardSummary,
  DocumentDetail,
  DocumentExtractionResponse,
  NotificationItem,
  OfficialWorkloadItem,
  PaginatedResponse,
  PetitionDetail,
  PetitionSummary,
  StatusHistoryItem,
  AssignmentItem,
  SystemSettingItem,
  TokenResponse,
  TrendPoint,
  User,
  WorkflowTransitionItem,
} from "../types";

export const authApi = {
  login: async (email: string, password: string) => {
    const { data } = await apiClient.post<TokenResponse>("/auth/login", { email, password });
    return data;
  },
  logout: async (refreshToken?: string | null) => {
    await apiClient.post("/auth/logout", { refresh_token: refreshToken ?? null });
  },
  me: async () => {
    const { data } = await apiClient.get<User>("/auth/me");
    return data;
  },
  forgotPassword: async (email: string) => {
    const { data } = await apiClient.post<{ message: string; dev_reset_token?: string }>(
      "/auth/forgot-password",
      { email }
    );
    return data;
  },
  resetPassword: async (token: string, new_password: string) => {
    const { data } = await apiClient.post<{ message: string }>("/auth/reset-password", {
      token,
      new_password,
    });
    return data;
  },
  changePassword: async (current_password: string, new_password: string) => {
    const { data } = await apiClient.post<{ message: string }>("/auth/change-password", {
      current_password,
      new_password,
    });
    return data;
  },
};

export const usersApi = {
  list: async (params?: { role?: string; active?: boolean }) => {
    const { data } = await apiClient.get<User[]>("/users", { params });
    return data;
  },
  create: async (payload: {
    name: string;
    email: string;
    password: string;
    role: string;
    department?: string;
    designation?: string;
  }) => {
    const { data } = await apiClient.post<User>("/users", payload);
    return data;
  },
  update: async (id: string, payload: Partial<User>) => {
    const { data } = await apiClient.patch<User>(`/users/${id}`, payload);
    return data;
  },
  deactivate: async (id: string) => {
    const { data } = await apiClient.patch<User>(`/users/${id}/deactivate`);
    return data;
  },
};

export const categoriesApi = {
  list: async (activeOnly = false) => {
    const { data } = await apiClient.get<Category[]>("/categories", {
      params: { active_only: activeOnly },
    });
    return data;
  },
  create: async (payload: {
    name: string;
    description?: string;
    pending_threshold_days: number;
  }) => {
    const { data } = await apiClient.post<Category>("/categories", payload);
    return data;
  },
  update: async (
    id: string,
    payload: { name?: string; description?: string; pending_threshold_days?: number; active?: boolean }
  ) => {
    const { data } = await apiClient.patch<Category>(`/categories/${id}`, payload);
    return data;
  },
};

export interface PetitionListParams {
  search?: string;
  status?: string;
  category_id?: string;
  official_id?: string;
  priority?: string;
  overdue?: boolean;
  min_pending_days?: number;
  date_from?: string;
  date_to?: string;
  sort_by?: string;
  sort_order?: string;
  page?: number;
  page_size?: number;
}

export const petitionsApi = {
  list: async (params: PetitionListParams) => {
    const { data } = await apiClient.get<PaginatedResponse<PetitionSummary>>("/petitions", {
      params,
    });
    return data;
  },
  get: async (id: string) => {
    const { data } = await apiClient.get<PetitionDetail>(`/petitions/${id}`);
    return data;
  },
  create: async (payload: Record<string, unknown>) => {
    const { data } = await apiClient.post<PetitionDetail>("/petitions", payload);
    return data;
  },
  update: async (id: string, payload: Record<string, unknown>) => {
    const { data } = await apiClient.patch<PetitionDetail>(`/petitions/${id}`, payload);
    return data;
  },
  history: async (id: string) => {
    const { data } = await apiClient.get<StatusHistoryItem[]>(`/petitions/${id}/history`);
    return data;
  },
  assignments: async (id: string) => {
    const { data } = await apiClient.get<AssignmentItem[]>(`/petitions/${id}/assignments`);
    return data;
  },
  assign: async (id: string, official_id: string, reason: string) => {
    const { data } = await apiClient.post<PetitionDetail>(`/petitions/${id}/assign`, {
      official_id,
      reason,
    });
    return data;
  },
  reassign: async (id: string, new_official_id: string, reason: string) => {
    const { data } = await apiClient.post<PetitionDetail>(`/petitions/${id}/reassign`, {
      new_official_id,
      reason,
    });
    return data;
  },
  updateStatus: async (id: string, new_status: string, remarks: string) => {
    const { data } = await apiClient.patch<PetitionDetail>(`/petitions/${id}/status`, {
      new_status,
      remarks,
    });
    return data;
  },
  addRemark: async (id: string, remarks: string, action_type = "remark") => {
    const { data } = await apiClient.post<PetitionDetail>(`/petitions/${id}/remarks`, {
      remarks,
      action_type,
    });
    return data;
  },
};

export const documentsApi = {
  list: async (params?: { ocr_status?: string; unattached_only?: boolean }) => {
    const { data } = await apiClient.get<DocumentDetail[]>("/documents", { params });
    return data;
  },
  upload: async (
    file: File,
    petitionId?: string,
    onProgress?: (percent: number) => void
  ) => {
    const form = new FormData();
    form.append("file", file);
    if (petitionId) form.append("petition_id", petitionId);
    const { data } = await apiClient.post<DocumentDetail>("/documents/upload", form, {
      onUploadProgress: (evt) => {
        if (evt.total && onProgress) {
          onProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      },
    });
    return data;
  },
  extract: async (documentId: string) => {
    const { data } = await apiClient.post<DocumentExtractionResponse>(
      `/documents/${documentId}/extract`
    );
    return data;
  },
  get: async (documentId: string) => {
    const { data } = await apiClient.get<DocumentDetail>(`/documents/${documentId}`);
    return data;
  },
  downloadBlob: async (documentId: string, inline = true) => {
    const { data } = await apiClient.get<Blob>(`/documents/${documentId}/download`, {
      params: { inline },
      responseType: "blob",
    });
    return data;
  },
};

export const aiApi = {
  classify: async (subject: string, description: string) => {
    const { data } = await apiClient.post<ClassifyResponse>("/ai/classify", {
      subject,
      description,
    });
    return data;
  },
  health: async () => {
    const { data } = await apiClient.get("/ai/health");
    return data;
  },
};

export const dashboardApi = {
  summary: async () => {
    const { data } = await apiClient.get<DashboardSummary>("/dashboard/summary");
    return data;
  },
  trends: async () => {
    const { data } = await apiClient.get<TrendPoint[]>("/dashboard/trends");
    return data;
  },
  categories: async () => {
    const { data } = await apiClient.get<CategoryDistributionItem[]>(
      "/dashboard/category-distribution"
    );
    return data;
  },
  workload: async () => {
    const { data } = await apiClient.get<OfficialWorkloadItem[]>("/dashboard/official-workload");
    return data;
  },
  overdue: async () => {
    const { data } = await apiClient.get<{ total_overdue: number; items: PetitionSummary[] }>(
      "/dashboard/overdue"
    );
    return data;
  },
};

export const notificationsApi = {
  list: async () => {
    const { data } = await apiClient.get<{ unread_count: number; items: NotificationItem[] }>(
      "/notifications"
    );
    return data;
  },
  markRead: async (id: string) => {
    const { data } = await apiClient.patch(`/notifications/${id}/read`);
    return data;
  },
};

export const reportsApi = {
  petitions: async (params?: { category_id?: string; date_from?: string; date_to?: string }) => {
    const { data } = await apiClient.get("/reports/petitions", { params });
    return data;
  },
  workload: async () => {
    const { data } = await apiClient.get<{ officials: OfficialWorkloadItem[] }>("/reports/workload");
    return data;
  },
  processingTime: async (params?: {
    category_id?: string;
    date_from?: string;
    date_to?: string;
  }) => {
    const { data } = await apiClient.get("/reports/processing-time", { params });
    return data;
  },
  exportCsv: async (params?: {
    category_id?: string;
    status?: string;
    date_from?: string;
    date_to?: string;
  }) => {
    const { data } = await apiClient.get<Blob>("/reports/export", {
      params,
      responseType: "blob",
    });
    return data;
  },
};

export const auditApi = {
  list: async (params?: { action?: string; entity_type?: string; limit?: number }) => {
    const { data } = await apiClient.get<AuditEventItem[]>("/audit", { params });
    return data;
  },
};

export const settingsApi = {
  list: async () => {
    const { data } = await apiClient.get<SystemSettingItem[]>("/settings");
    return data;
  },
  upsert: async (key: string, value_json: Record<string, unknown>, description?: string) => {
    const { data } = await apiClient.put<SystemSettingItem>(`/settings/${key}`, {
      value_json,
      description,
    });
    return data;
  },
  listTransitions: async () => {
    const { data } = await apiClient.get<WorkflowTransitionItem[]>(
      "/settings/workflow-transitions"
    );
    return data;
  },
  updateTransition: async (
    id: string,
    payload: { allowed_roles: string[]; requires_remark: boolean; active: boolean }
  ) => {
    const { data } = await apiClient.patch<WorkflowTransitionItem>(
      `/settings/workflow-transitions/${id}`,
      payload
    );
    return data;
  },
};
