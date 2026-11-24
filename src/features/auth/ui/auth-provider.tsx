"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import {
  ensureAuthRestored,
  getAuthSnapshot,
  getServerAuthSnapshot,
  subscribeAuth,
  type AuthSnapshot,
} from "../model/session-store";

const AuthContext = createContext(false);

export function AuthProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    void ensureAuthRestored();
  }, []);

  return <AuthContext.Provider value={true}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthSnapshot {
  const ready = useContext(AuthContext);
  const snapshot = useSyncExternalStore(subscribeAuth, getAuthSnapshot, getServerAuthSnapshot);
  if (!ready) {
    throw new Error("useAuth requires AuthProvider");
  }
  return snapshot;
}
