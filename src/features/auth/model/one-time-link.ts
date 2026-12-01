import { ApiError } from "@/shared";
import { resetPassword, verifyEmail } from "../api/auth-api";

/**
 * One-time email and reset secrets stay in this module for the current tab.
 * They are not written to storage, cookies, history.state, or logs.
 * One settled request is shared so a second click or a Strict Mode remount cannot post it again.
 */

const ONE_TIME_TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const ONE_TIME_MARKER = "pacificvidoOneTime";

export type OneTimeMarker = "email-verified" | "password-reset";

export type OneTimeStatus =
  | "preparing"
  | "ready"
  | "submitting"
  | "success"
  | "missing"
  | "malformed"
  | "invalid"
  | "rate-limit"
  | "uncertain"
  | "password-rejected";

export interface OneTimeView {
  status: OneTimeStatus;
}

const PREPARING: OneTimeView = { status: "preparing" };

let heldVerifyToken: string | null = null;
let verifyView: OneTimeView | null = null;
let verifyFlight: { token: string; promise: Promise<OneTimeView> } | null = null;
const verifyListeners = new Set<() => void>();

let heldResetToken: string | null = null;
let resetView: OneTimeView | null = null;
let resetFlight: { token: string; promise: Promise<OneTimeView> } | null = null;
const resetListeners = new Set<() => void>();

export function isOneTimeToken(value: string): boolean {
  return ONE_TIME_TOKEN.test(value);
}

export function getOneTimeServerSnapshot(): OneTimeView {
  return PREPARING;
}

export function subscribeVerify(listener: () => void): () => void {
  verifyListeners.add(listener);
  return () => verifyListeners.delete(listener);
}

export function getVerifySnapshot(): OneTimeView {
  return verifyView ?? PREPARING;
}

export function subscribeReset(listener: () => void): () => void {
  resetListeners.add(listener);
  return () => resetListeners.delete(listener);
}

export function getResetSnapshot(): OneTimeView {
  return resetView ?? PREPARING;
}

export function captureEmailVerificationToken(): OneTimeView {
  return capture("verify");
}

export function capturePasswordResetToken(): OneTimeView {
  return capture("reset");
}

export function submitEmailVerification(): Promise<OneTimeView> {
  if (verifyView && isTerminal(verifyView.status)) return Promise.resolve(verifyView);
  const token = heldVerifyToken;
  if (verifyFlight && verifyFlight.token === token) return verifyFlight.promise;
  if (!token || !isOneTimeToken(token)) return Promise.resolve(finishVerify({ status: "missing" }, false));

  const deferred = defer<OneTimeView>();
  verifyFlight = { token, promise: deferred.promise };
  setVerifyView({ status: "submitting" });
  void verifyEmail(token).then(
    () => deferred.resolve(finishVerify({ status: "success" }, false)),
    (error: unknown) => {
      const next = classifyFailure(error, false);
      deferred.resolve(finishVerify(next, next.status === "rate-limit"));
    },
  );
  return deferred.promise;
}

export function submitPasswordReset(newPassword: string): Promise<OneTimeView> {
  if (resetView && isTerminal(resetView.status)) return Promise.resolve(resetView);
  const token = heldResetToken;
  if (resetFlight && resetFlight.token === token) return resetFlight.promise;
  if (!token || !isOneTimeToken(token)) return Promise.resolve(finishReset({ status: "missing" }, false));

  const deferred = defer<OneTimeView>();
  resetFlight = { token, promise: deferred.promise };
  setResetView({ status: "submitting" });
  void resetPassword(token, newPassword).then(
    () => deferred.resolve(finishReset({ status: "success" }, false)),
    (error: unknown) => {
      const next = classifyFailure(error, true);
      const keepToken = next.status === "rate-limit" || next.status === "password-rejected";
      deferred.resolve(finishReset(next, keepToken));
    },
  );
  return deferred.promise;
}

export function rememberOneTimeMarker(marker: OneTimeMarker): void {
  const url = new URL(window.location.href);
  url.searchParams.delete("token");
  const next = `${url.pathname}${url.search}${url.hash}`;
  const base = scrubStoredToken(window.history.state) as Record<string, unknown> | null;
  const state = base && typeof base === "object" ? { ...base } : {};
  delete state.token;
  delete state.accessToken;
  delete state.password;
  delete state.newPassword;
  state[ONE_TIME_MARKER] = marker;
  window.history.replaceState(state, "", next);
}

export function resetOneTimeLinkForTests(): void {
  heldVerifyToken = null;
  verifyView = null;
  verifyFlight = null;
  heldResetToken = null;
  resetView = null;
  resetFlight = null;
  emit(verifyListeners);
  emit(resetListeners);
}

function capture(kind: "verify" | "reset"): OneTimeView {
  const fromUrl = readTokenParam();
  if (fromUrl !== null) {
    stripTokenQuery(fromUrl);
    if (!isOneTimeToken(fromUrl)) {
      clearHeld(kind);
      clearFlight(kind);
      return publish(kind, { status: "malformed" }, false);
    }
    const held = kind === "verify" ? heldVerifyToken : heldResetToken;
    if (held !== fromUrl) {
      setHeld(kind, fromUrl);
      clearFlight(kind);
      return publish(kind, { status: "ready" }, true);
    }
    return currentView(kind);
  }

  const marker = readOneTimeMarker();
  if ((kind === "verify" && marker === "email-verified") || (kind === "reset" && marker === "password-reset")) {
    clearHeld(kind);
    return publish(kind, { status: "success" }, false);
  }

  const existing = kind === "verify" ? verifyView : resetView;
  if (existing) return existing;

  const held = kind === "verify" ? heldVerifyToken : heldResetToken;
  if (held && isOneTimeToken(held)) return publish(kind, { status: "ready" }, true);
  return publish(kind, { status: "missing" }, false);
}

function publish(kind: "verify" | "reset", next: OneTimeView, keepToken: boolean): OneTimeView {
  if (!keepToken) clearHeld(kind);
  if (kind === "verify") {
    setVerifyView(next);
    return getVerifySnapshot();
  }
  setResetView(next);
  return getResetSnapshot();
}

function finishVerify(next: OneTimeView, keepToken: boolean): OneTimeView {
  if (!keepToken) heldVerifyToken = null;
  setVerifyView(next);
  verifyFlight = null;
  return getVerifySnapshot();
}

function finishReset(next: OneTimeView, keepToken: boolean): OneTimeView {
  if (!keepToken) heldResetToken = null;
  setResetView(next);
  resetFlight = null;
  return getResetSnapshot();
}

function classifyFailure(error: unknown, allowPassword: boolean): OneTimeView {
  if (!(error instanceof ApiError)) return { status: "uncertain" };
  if (error.kind === "validation") {
    if (allowPassword && error.serverMessage === "password is invalid") return { status: "password-rejected" };
    return { status: "invalid" };
  }
  if (error.kind === "rate-limit") return { status: "rate-limit" };
  return { status: "uncertain" };
}

function isTerminal(status: OneTimeStatus): boolean {
  return (
    status === "success" ||
    status === "invalid" ||
    status === "uncertain" ||
    status === "missing" ||
    status === "malformed"
  );
}

function readTokenParam(): string | null {
  const params = new URLSearchParams(window.location.search);
  if (!params.has("token")) return null;
  return params.get("token") ?? "";
}

function stripTokenQuery(token: string): void {
  const url = new URL(window.location.href);
  url.searchParams.delete("token");
  const next = `${url.pathname}${url.search}${url.hash}`;
  // Keep Next's __NA flag on the first write so the patched replaceState stores
  // the scrubbed tree instead of replaying the original search.
  window.history.replaceState(scrubStoredToken(window.history.state), "", next);
  // A second write without __NA makes Next copy that scrubbed tree and point
  // the router at the URL that no longer has the secret.
  const plain = scrubStoredToken(window.history.state);
  if (plain && typeof plain === "object") {
    delete (plain as Record<string, unknown>).__NA;
    delete (plain as Record<string, unknown>)._N;
  }
  window.history.replaceState(plain, "", next);
  scrubTokenFromDocument(token);
}

function scrubStoredToken(value: unknown): unknown {
  if (typeof value === "string") return stripTokenText(value);
  if (Array.isArray(value)) return value.map((item) => scrubStoredToken(item));
  if (!value || typeof value !== "object") return value;
  const next: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (key === "token" || key === "password" || key === "newPassword" || key === "accessToken") continue;
    next[key] = scrubStoredToken(entry);
  }
  return next;
}

function stripTokenText(value: string): string {
  return value
    .replace(/([?&])token=[^&#"'\s]*/g, "$1")
    .replace(/[?&](?=$|[?#])/g, "")
    .replace(/\?&/g, "?")
    .replace(/&&/g, "&");
}

function scrubTokenFromDocument(token: string): void {
  if (token.length < 8) return;
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    if (current.textContent?.includes(token) || current.textContent?.includes("token=")) {
      nodes.push(current as Text);
    }
    current = walker.nextNode();
  }
  for (const node of nodes) {
    node.textContent = stripTokenText((node.textContent ?? "").split(token).join(""));
  }
}

function readOneTimeMarker(): OneTimeMarker | null {
  const state = window.history.state as unknown;
  if (!state || typeof state !== "object") return null;
  const value = (state as Record<string, unknown>)[ONE_TIME_MARKER];
  if (value === "email-verified" || value === "password-reset") return value;
  return null;
}

function currentView(kind: "verify" | "reset"): OneTimeView {
  return kind === "verify" ? getVerifySnapshot() : getResetSnapshot();
}

function setHeld(kind: "verify" | "reset", token: string): void {
  if (kind === "verify") heldVerifyToken = token;
  else heldResetToken = token;
}

function clearHeld(kind: "verify" | "reset"): void {
  if (kind === "verify") heldVerifyToken = null;
  else heldResetToken = null;
}

function clearFlight(kind: "verify" | "reset"): void {
  if (kind === "verify") verifyFlight = null;
  else resetFlight = null;
}

function setVerifyView(next: OneTimeView): void {
  if (verifyView?.status === next.status) return;
  verifyView = next;
  emit(verifyListeners);
}

function setResetView(next: OneTimeView): void {
  if (resetView?.status === next.status) return;
  resetView = next;
  emit(resetListeners);
}

function emit(listeners: Set<() => void>): void {
  for (const listener of listeners) listener();
}

function defer<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
