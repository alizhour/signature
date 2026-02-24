"use client";

import { Provider } from "react-redux";
import { PersistGate } from "redux-persist/integration/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import { store, persistor } from "@/store";
import { setApiStore } from "@/lib/api/client";
import { SyncAuthCookie } from "./SyncAuthCookie";

setApiStore(store);

const theme = createTheme();

export function StoreProvider({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <SyncAuthCookie>
          <ThemeProvider theme={theme}>
            <CssBaseline />
            {children}
          </ThemeProvider>
        </SyncAuthCookie>
      </PersistGate>
    </Provider>
  );
}
