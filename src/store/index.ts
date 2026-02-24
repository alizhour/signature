import { combineReducers, configureStore } from "@reduxjs/toolkit";
import {
  persistStore,
  persistReducer,
  type PersistConfig,
} from "redux-persist";
import storage from "redux-persist/lib/storage";
import healthReducer from "./slices/healthSlice";
import authReducer from "./slices/authSlice";

const rootReducer = combineReducers({
  health: healthReducer,
  auth: authReducer,
});

const authPersistConfig: PersistConfig<ReturnType<typeof authReducer>> = {
  key: "auth",
  storage,
  whitelist: ["accessToken", "refreshToken", "expiresIn", "user"],
};

const persistedRootReducer = combineReducers({
  health: healthReducer,
  auth: persistReducer(authPersistConfig, authReducer),
});

export const store = configureStore({
  reducer: persistedRootReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ["persist/PERSIST", "persist/REHYDRATE"],
      },
    }),
});

export const persistor = persistStore(store);

export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = typeof store.dispatch;
