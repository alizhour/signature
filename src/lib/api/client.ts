import axios, {
  type InternalAxiosRequestConfig,
  type AxiosError,
} from "axios";
import type { Store } from "@reduxjs/toolkit";
import type { RootState } from "@/store";
import { setTokens, clearAuth } from "@/store/slices/authSlice";
import { refresh } from "./authApi";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3002";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
});

let storeRef: Store<RootState> | null = null;

export function setApiStore(store: Store<RootState>): void {
  storeRef = store;
}

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = storeRef?.getState().auth.accessToken ?? null;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const SIGN_IN_PATH = "/sign-in";

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
      _skipAuthRefresh?: boolean;
    };

    if (error.response?.status !== 401 || !originalRequest) {
      return Promise.reject(error);
    }

    if (originalRequest._skipAuthRefresh) {
      storeRef?.dispatch(clearAuth());
      if (typeof window !== "undefined") window.location.href = SIGN_IN_PATH;
      return Promise.reject(error);
    }

    const state = storeRef?.getState();
    const refreshToken = state?.auth.refreshToken ?? null;

    if (!refreshToken) {
      storeRef?.dispatch(clearAuth());
      if (typeof window !== "undefined") window.location.href = SIGN_IN_PATH;
      return Promise.reject(error);
    }

    if (originalRequest._retry) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const data = await refresh(refreshToken);
      storeRef?.dispatch(
        setTokens({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          expiresIn: data.expiresIn,
        })
      );
      originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
      return apiClient(originalRequest);
    } catch {
      storeRef?.dispatch(clearAuth());
      if (typeof window !== "undefined") window.location.href = SIGN_IN_PATH;
      return Promise.reject(error);
    }
  }
);
