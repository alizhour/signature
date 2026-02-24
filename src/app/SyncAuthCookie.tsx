"use client";

import { useEffect } from "react";
import { useAppSelector } from "@/store/hooks";
import { setAuthCookie } from "@/lib/authCookie";

/** After rehydration, set auth cookie if we have tokens so middleware can allow access. */
export function SyncAuthCookie({ children }: { children: React.ReactNode }) {
  const accessToken = useAppSelector((state) => state.auth.accessToken);

  useEffect(() => {
    if (accessToken) setAuthCookie();
  }, [accessToken]);

  return <>{children}</>;
}
