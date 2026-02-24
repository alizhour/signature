import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { login as loginApi, refresh as refreshApi } from "@/lib/api/authApi";
import { setAuthCookie, clearAuthCookie } from "@/lib/authCookie";

export type AuthUser = { id: string; email: string; role: string };

export type AuthState = {
  accessToken: string | null;
  refreshToken: string | null;
  expiresIn: number | null;
  user: AuthUser | null;
};

const initialState: AuthState = {
  accessToken: null,
  refreshToken: null,
  expiresIn: null,
  user: null,
};

export const login = createAsyncThunk(
  "auth/login",
  async (
    { email, password }: { email: string; password: string },
    { rejectWithValue }
  ) => {
    try {
      const res = await loginApi(email, password);
      return res;
    } catch (e) {
      return rejectWithValue(e);
    }
  }
);

export const refreshTokens = createAsyncThunk(
  "auth/refresh",
  async (_, { getState, rejectWithValue }) => {
    const state = getState() as { auth: AuthState };
    const refreshToken = state.auth.refreshToken;
    if (!refreshToken) return rejectWithValue(new Error("No refresh token"));
    try {
      const res = await refreshApi(refreshToken);
      return res;
    } catch (e) {
      return rejectWithValue(e);
    }
  }
);

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setAuth(
      state,
      action: {
        payload: {
          accessToken: string;
          refreshToken: string;
          expiresIn: number;
          user?: AuthUser | null;
        };
      }
    ) {
      state.accessToken = action.payload.accessToken;
      state.refreshToken = action.payload.refreshToken;
      state.expiresIn = action.payload.expiresIn;
      state.user = action.payload.user ?? state.user;
    },
    setTokens(
      state,
      action: {
        payload: {
          accessToken: string;
          refreshToken: string;
          expiresIn: number;
        };
      }
    ) {
      state.accessToken = action.payload.accessToken;
      state.refreshToken = action.payload.refreshToken;
      state.expiresIn = action.payload.expiresIn;
    },
    clearAuth(state) {
      state.accessToken = null;
      state.refreshToken = null;
      state.expiresIn = null;
      state.user = null;
      clearAuthCookie();
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(login.fulfilled, (state, action) => {
        state.accessToken = action.payload.accessToken;
        state.refreshToken = action.payload.refreshToken;
        state.expiresIn = action.payload.expiresIn;
        setAuthCookie();
      })
      .addCase(refreshTokens.fulfilled, (state, action) => {
        state.accessToken = action.payload.accessToken;
        state.refreshToken = action.payload.refreshToken;
        state.expiresIn = action.payload.expiresIn;
        setAuthCookie();
      });
  },
});

export const { setAuth, setTokens, clearAuth } = authSlice.actions;
export default authSlice.reducer;
