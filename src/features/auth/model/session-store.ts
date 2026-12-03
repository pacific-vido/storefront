import type { AuthAccount } from "@/entities/user";
import { abandonApiSession, ApiError, getAccessToken, refreshAccessToken, resetApiClientForTests, setAccessToken } from "@/shared";
import { changePassword as requestPasswordChange, fetchCurrentAccount, loginAccount, logoutAccount, updateProfile as requestProfileUpdate } from "../api/auth-api";
import { LOGOUT_UNCONFIRMED, type LoginNotice } from "./messages";

export type AuthStatus = "initializing" | "authenticated" | "unauthenticated";

export interface AuthSnapshot {
  status: AuthStatus;
  user: AuthAccount | null;
  logoutError: string | null;
  loginNotice: LoginNotice | null;
}

const initialSnapshot: AuthSnapshot = {
  status: "initializing",
  user: null,
  logoutError: null,
  loginNotice: null,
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
  publish({ status: "authenticated", user: session.user, logoutError: null, loginNotice: null });
}

export async function signOut(): Promise<void> {
  try {
    await logoutAccount();
  } catch {
    publish({ ...snapshot, logoutError: LOGOUT_UNCONFIRMED });
    return;
  }
  setAccessToken(null);
  publish({ status: "unauthenticated", user: null, logoutError: null, loginNotice: null });
}

/**
 * Loads GET /api/auth/me and replaces the signed-in account.
 * A 401 ends the local session. A transport failure leaves the current account in place.
 */
export async function refreshCurrentAccount(): Promise<AuthAccount | null> {
  const seen = writeId;
  if (snapshot.status !== "authenticated" || !snapshot.user) return null;
  try {
    const user = await fetchCurrentAccount();
    if (seen !== writeId) return snapshot.status === "authenticated" ? snapshot.user : null;
    publish({
      status: "authenticated",
      user,
      logoutError: snapshot.logoutError,
      loginNotice: snapshot.loginNotice,
    });
    return user;
  } catch (error) {
    if (seen !== writeId) return snapshot.status === "authenticated" ? snapshot.user : null;
    if (error instanceof ApiError && error.kind === "unauthorized") {
      endLocalSession("session-ended");
      return null;
    }
    return snapshot.user;
  }
}

export async function updateProfile(displayName: string): Promise<AuthAccount> {
  const seen = writeId;
  const user = await requestProfileUpdate(displayName);
  if (seen !== writeId || snapshot.status !== "authenticated") return user;
  if (snapshot.user && snapshot.user.id !== user.id) throw new ApiError("server", 200);
  publish({ status: "authenticated", user, logoutError: null, loginNotice: null });
  return user;
}

/**
 * Replaces the password, then drops the tab session.
 * A successful response means every refresh session is already revoked, so this
 * does not call logout or refresh and does not try to restore the old cookie.
 */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await requestPasswordChange({ currentPassword, newPassword });
  endLocalSession("password-updated");
}

/** Clears the access token and auth state without a network logout or refresh. */
export function endLocalSession(notice: LoginNotice | null = null): void {
  abandonApiSession();
  publish({ status: "unauthenticated", user: null, logoutError: null, loginNotice: notice });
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
    publish({ status: "authenticated", user, logoutError: null, loginNotice: null });
  } catch {
    if (seen !== writeId) return;
    setAccessToken(null);
    publish({ status: "unauthenticated", user: null, logoutError: null, loginNotice: null });
  }
}

function publish(next: AuthSnapshot): void {
  snapshot = next;
  writeId += 1;
  for (const listener of listeners) listener();
}
