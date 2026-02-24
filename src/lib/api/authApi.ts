import axios from "axios";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3002";

/** Used for login/refresh only; no interceptors to avoid circular 401 handling. */
export const authApi = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
});

export type LoginResponse = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

export type RefreshResponse = LoginResponse;

export async function login(
  email: string,
  password: string
): Promise<LoginResponse> {
  const { data } = await authApi.post<LoginResponse>("/auth/login", {
    email,
    password,
  });
  return data;
}

export async function refresh(refreshToken: string): Promise<RefreshResponse> {
  const { data } = await authApi.post<RefreshResponse>("/auth/refresh", {
    refreshToken,
  });
  return data;
}
