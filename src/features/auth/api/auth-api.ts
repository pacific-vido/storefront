import { parseAuthAccount, type AuthAccount } from "@/entities/user";
import { API_PATHS, ApiError, apiRequest, isAccessTokenShape } from "@/shared";

export interface SignedInSession {
  accessToken: string;
  user: AuthAccount;
}

export async function registerAccount(input: {
  displayName: string;
  email: string;
  password: string;
}): Promise<void> {
  const result = await apiRequest(API_PATHS.register, {
    method: "POST",
    auth: "none",
    retryOnUnauthorized: false,
    json: {
      displayName: input.displayName,
      email: input.email,
      password: input.password,
    },
  });
  if (result.status !== 201) throw new ApiError("server", result.status);
}

export async function loginAccount(input: { email: string; password: string }): Promise<SignedInSession> {
  const result = await apiRequest(API_PATHS.login, {
    method: "POST",
    auth: "none",
    retryOnUnauthorized: false,
    json: { email: input.email, password: input.password },
  });
  if (result.status !== 200) throw new ApiError("server", result.status);
  const session = parseSignedInSession(result.body);
  if (!session) throw new ApiError("server", result.status);
  return session;
}

export async function logoutAccount(): Promise<void> {
  const result = await apiRequest(API_PATHS.logout, {
    method: "POST",
    auth: "none",
    retryOnUnauthorized: false,
  });
  if (result.status !== 200) throw new ApiError("server", result.status);
}

export async function fetchCurrentAccount(): Promise<AuthAccount> {
  const result = await apiRequest(API_PATHS.me, { method: "GET" });
  if (result.status !== 200) throw new ApiError("server", result.status);
  const account = parseAuthAccount(result.body);
  if (!account) throw new ApiError("server", result.status);
  return account;
}

function parseSignedInSession(value: unknown): SignedInSession | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (record.tokenType !== "Bearer") return null;
  if (!isAccessTokenShape(record.accessToken)) return null;
  const user = parseAuthAccount(record.user);
  if (!user) return null;
  return { accessToken: record.accessToken, user };
}
