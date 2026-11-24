import type { AuthAccount } from "@/entities/user";
import { getAccessToken, refreshAccessToken, resetApiClientForTests, setAccessToken } from "@/shared";
import { fetchCurrentAccount, loginAccount, logoutAccount } from "../api/auth-api";
import { LOGOUT_UNCONFIRMED } from "./messages";

export type AuthStatus = "initializing" | "authenticated" | "unauthenticated";

export interface AuthSnapshot {
  status: AuthStatus;
  user: AuthAccount | null;
  logoutError: string | null;
}

const initialSnapshot: AuthSnapshot = {
  status: "initializing",
  user: null,
  logoutError: null,
};

let snapshot: AuthSnapshot = initialSnapshot;
let writeId = 0;
let restoring: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function getAuthSnapshot(): AuthSnapshot {
  return snapshot;
}

export function getServerAuthSnapshot(): AuthSnapshot {
  return initialSnapshot;
}

export function subscribeAuth(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function ensureAuthRestored(): Promise<void> {
  if (snapshot.status !== "initializing") return Promise.resolve();
  if (!restoring) {
    const pending = restore().finally(() => {
      if (restoring === pending) restoring = null;
    });
    restoring = pending;
  }
  return restoring;
}

export async function signIn(email: string, password: string): Promise<void> {
  const session = await loginAccount({ email, password });
  setAccessToken(session.accessToken);
  publish({ status: "authenticated", user: session.user, logoutError: null });
}

export async function signOut(): Promise<void> {
  try {
    await logoutAccount();
  } catch {
    publish({ ...snapshot, logoutError: LOGOUT_UNCONFIRMED });
    return;
  }
  setAccessToken(null);
  publish({ status: "unauthenticated", user: null, logoutError: null });
}

export function resetAuthSessionForTests(): void {
  restoring = null;
  resetApiClientForTests();
  publish({ ...initialSnapshot });
}

async function restore(): Promise<void> {
  const seen = writeId;
  try {
    if (!getAccessToken()) await refreshAccessToken();
    const user = await fetchCurrentAccount();
    if (seen !== writeId) return;
    publish({ status: "authenticated", user, logoutError: null });
  } catch {
    if (seen !== writeId) return;
    setAccessToken(null);
    publish({ status: "unauthenticated", user: null, logoutError: null });
  }
}

function publish(next: AuthSnapshot): void {
  snapshot = next;
  writeId += 1;
  for (const listener of listeners) listener();
}
