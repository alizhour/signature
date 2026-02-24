import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { getHealth, type HealthResponse } from "@/lib/api/health";

export const fetchHealth = createAsyncThunk(
  "health/fetch",
  async (_, { rejectWithValue }) => {
    try {
      return await getHealth();
    } catch (e) {
      return rejectWithValue(e);
    }
  }
);

type HealthState = {
  data: HealthResponse | null;
  loading: boolean;
  error: unknown;
};

const initialState: HealthState = {
  data: null,
  loading: false,
  error: null,
};

const healthSlice = createSlice({
  name: "health",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchHealth.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchHealth.fulfilled, (state, action) => {
        state.loading = false;
        state.data = action.payload;
        state.error = null;
      })
      .addCase(fetchHealth.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload ?? action.error;
      });
  },
});

export default healthSlice.reducer;
