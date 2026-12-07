/**
 * Invitation secrets stay in this module for the current tab.
 * They are not written to storage, cookies, history.state, or logs.
 */

const INVITATION_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type InvitationTokenState = "ready" | "missing" | "malformed";

export type InvitationTokenView = InvitationTokenState | "preparing";

let heldToken: string | null = null;
let tokenView: InvitationTokenView = "preparing";
const tokenListeners = new Set<() => void>();

export function isInvitationToken(value: string): boolean {
  return INVITATION_TOKEN.test(value);
}

export function readInvitationToken(): string | null {
  return heldToken && isInvitationToken(heldToken) ? heldToken : null;
}

export function clearInvitationToken(): void {
  heldToken = null;
}

export function subscribeInvitationToken(listener: () => void): () => void {
  tokenListeners.add(listener);
  return () => tokenListeners.delete(listener);
}

export function getInvitationTokenSnapshot(): InvitationTokenView {
  return tokenView;
}

export function getInvitationTokenServerSnapshot(): InvitationTokenView {
  return "preparing";
}

export function markInvitationTokenMissing(): void {
  heldToken = null;
  publishTokenView("missing");
}

export function resetInvitationTokenForTests(): void {
  heldToken = null;
  publishTokenView("preparing");
}

/**
 * Reads `token` once, removes it from the address and history, and keeps it
 * in module memory so a later return from sign-in can still accept it.
 */
export function captureInvitationToken(): InvitationTokenState {
  if (typeof window === "undefined") return heldToken ? "ready" : "missing";
  const fromUrl = readTokenParam();
  if (fromUrl !== null) {
    stripTokenQuery();
    if (!isInvitationToken(fromUrl)) {
      heldToken = null;
      return publishTokenView("malformed");
    }
    heldToken = fromUrl;
    return publishTokenView("ready");
  }
  if (readInvitationToken()) return publishTokenView("ready");
  // A second pass, including Strict Mode, no longer has the query.
  // Keep the result of the pass that actually read it.
  if (tokenView === "malformed" || tokenView === "missing" || tokenView === "ready") return tokenView;
  return publishTokenView("missing");
}

function publishTokenView(next: InvitationTokenView): InvitationTokenState {
  if (tokenView !== next) {
    tokenView = next;
    for (const listener of tokenListeners) listener();
  }
  return next === "preparing" ? "missing" : next;
}

function readTokenParam(): string | null {
  const params = new URLSearchParams(window.location.search);
  if (!params.has("token")) return null;
  return params.get("token") ?? "";
}

function stripTokenQuery(): void {
  const url = new URL(window.location.href);
  const token = url.searchParams.get("token") ?? "";
  url.searchParams.delete("token");
  const next = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(scrubStoredToken(window.history.state), "", next);
  const plain = scrubStoredToken(window.history.state);
  if (plain && typeof plain === "object") {
    delete (plain as Record<string, unknown>).__NA;
    delete (plain as Record<string, unknown>)._N;
  }
  window.history.replaceState(plain, "", next);
  if (token.length >= 8) scrubTokenFromDocument(token);
}

function scrubStoredToken(value: unknown): unknown {
  if (typeof value === "string") return stripTokenText(value);
  if (Array.isArray(value)) return value.map((item) => scrubStoredToken(item));
  if (!value || typeof value !== "object") return value;
  const next: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (key === "token" || key === "password" || key === "accessToken") continue;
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
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    if (current.textContent?.includes(token) || current.textContent?.includes("token=")) nodes.push(current as Text);
    current = walker.nextNode();
  }
  for (const node of nodes) {
    node.textContent = stripTokenText((node.textContent ?? "").split(token).join(""));
  }
}
