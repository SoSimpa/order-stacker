import axios, { AxiosError } from "axios";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const api = axios.create({
  baseURL: API_BASE,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("access_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    if (error.response?.status === 401 && typeof window !== "undefined") {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface StackedWindow {
  window_start: string;
  window_end: string;
  order_count: number;
  total_spend: number;
  orders: Array<{
    id?: string;
    merchant?: string;
    order_number?: string;
    total_amount?: number;
    ordered_at?: string;
    items_json?: unknown;
  }>;
}

export const authApi = {
  register: (email: string, password: string) =>
    api.post<TokenResponse>("/auth/register", { email, password }),
  login: (email: string, password: string) =>
    api.post<TokenResponse>("/auth/login", { email, password }),
};

export const ordersApi = {
  triggerSync: (start_date?: string, end_date?: string) =>
    api.post<{ synced: number; uids_checked: number }>("/sync/trigger", {
      start_date,
      end_date,
    }),
  getStacked: (params: {
    window?: string;
    hours?: number;
    start_date?: string;
    end_date?: string;
  }) => api.get<StackedWindow[]>("/orders/stacked", { params }),
};
