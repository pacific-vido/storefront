import { publicApiBaseUrl } from "../config";
import { getAccessToken, isAccessTokenShape, setAccessToken } from "./access-token";
import { ApiError, kindForStatus } from "./errors";
import { ANONYMOUS_API_PATHS, API_PATHS } from "./paths";
import { withRefreshLock } from "./refresh-lock";
import { createSingleFlight } from "./single-flight";

const DEFAULT_TIMEOUT_MS = 10_000;

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  json?: unknown;
  /** UUID for the same logical create operation, including an auth retry. */
  idempotencyKey?: string;
  /** Ignored for anonymous auth routes. Those never send the access token. */
  auth?: "bearer" | "none";
  /** Protected requests retry once after a successful refresh. Default true. */
  retryOnUnauthorized?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ApiResult {
  status: number;
  body: unknown;
}

let sessionGeneration = 0;
const refreshFlight = createSingleFlight<string>();

/**
 * Drops the in-memory access token and ignores a refresh that is already in flight.
 * Does not call the network. Password change uses this because the server has
 * already revoked every refresh session.
 */
export function abandonApiSession(): void {
  sessionGeneration += 1;
  setAccessToken(null);
  refreshFlight.reset();
}

export function resetApiClientForTests(): void {
  abandonApiSession();
}

export async function apiRequest(path: string, options: ApiRequestOptions = {}): Promise<ApiResult> {
  const first = await sendOnce(path, options);
  if (first.status !== 401 || !canRetry(first.url, options)) {
    return settle(first);
  }
  if (options.signal?.aborted) throw new ApiError("network", null);
  try {
    await refreshAccessToken();
  } catch {
    return settle(first);
  }
  if (options.signal?.aborted) {
    throw new ApiError("network", null);
  }
  const second = await sendOnce(path, { ...options, retryOnUnauthorized: false });
  return settle(second);
}

/**
 * One refresh for every caller in this tab. The Web Lock inside also waits
 * for a refresh that another tab already started. A 401 from this call does
 * not start another refresh.
 */
export function refreshAccessToken(): Promise<string> {
  return refreshFlight.run(() => refreshInLock());
}

/** Lock + network only. Tests use this to simulate two tabs that do not share memory. */
export function refreshInLock(): Promise<string> {
  return withRefreshLock(() => requestRefresh());
}

async function requestRefresh(): Promise<string> {
  const started = sessionGeneration;
  const result = await sendOnce(API_PATHS.refresh, {
    method: "POST",
    auth: "none",
    retryOnUnauthorized: false,
  });
  if (started !== sessionGeneration) {
    throw new ApiError("network", null);
  }
  if (result.status === 401 || result.status === 403) {
    setAccessToken(null);
    throw new ApiError(kindForStatus(result.status), result.status);
  }
  if (result.status < 200 || result.status >= 300) {
    throw new ApiError(kindForStatus(result.status), result.status);
  }
  const token = readAccessToken(result.body);
  if (!token) {
    throw new ApiError("server", result.status);
  }
  setAccessToken(token);
  return token;
}

interface Exchange {
  status: number;
  body: unknown;
  url: URL;
}

async function sendOnce(path: string, options: ApiRequestOptions): Promise<Exchange> {
  const url = resolveApiUrl(path);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeoutSignal]) : timeoutSignal;
  const headers = new Headers();
  headers.set("Accept", "application/json");
  if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);
  if (options.json !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (sendsBearer(url.pathname, options.auth)) {
    const token = getAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.json !== undefined ? JSON.stringify(options.json) : undefined,
      credentials: "include",
      cache: "no-store",
      redirect: "error",
      signal,
    });
  } catch {
    if (timeoutSignal.aborted) throw new ApiError("timeout", null);
    throw new ApiError("network", null);
  }

  return { status: response.status, body: await readBody(response), url };
}

function settle(result: Exchange): ApiResult {
  if (result.status >= 200 && result.status < 300) {
    return { status: result.status, body: result.body };
  }
  throw new ApiError(
    kindForStatus(result.status),
    result.status,
    readServerMessage(result.body),
    readServerCode(result.body),
  );
}

function readServerMessage(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const message = (body as { message?: unknown }).message;
  if (typeof message !== "string") return null;
  const trimmed = message.trim();
  if (trimmed.length === 0 || trimmed.length > 180) return null;
  if (/[\r\n]|token=|smtp|stack|secret/i.test(trimmed)) return null;
  return trimmed;
}

function readServerCode(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const code = (body as { code?: unknown }).code;
  if (typeof code !== "string" || !/^[A-Z0-9_]{1,64}$/.test(code)) return null;
  return code;
}

function resolveApiUrl(path: string): URL {
  const base = publicApiBaseUrl();
  if (!base) throw new ApiError("unconfigured", null);
  let url: URL;
  try {
    url = new URL(path, `${base}/`);
  } catch {
    throw new ApiError("network", null);
  }
  if (url.origin !== base) throw new ApiError("network", null);
  return url;
}

function sendsBearer(pathname: string, auth: ApiRequestOptions["auth"]): boolean {
  if (ANONYMOUS_API_PATHS.has(pathname)) return false;
  return auth !== "none";
}

function canRetry(url: URL, options: ApiRequestOptions): boolean {
  if (options.retryOnUnauthorized === false) return false;
  if (ANONYMOUS_API_PATHS.has(url.pathname)) return false;
  return true;
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.trim() === "") return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function readAccessToken(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const token = (body as { accessToken?: unknown }).accessToken;
  return isAccessTokenShape(token) ? token : null;
}
