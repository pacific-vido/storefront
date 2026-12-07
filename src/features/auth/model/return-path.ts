/** Paths a signed-in person may return to. The value must match exactly. */
export const AUTH_RETURN_PATHS = ["/invitations/accept"] as const;

const returnListeners = new Set<() => void>();
let returnSnapshot: AuthReturnPath | null | undefined = undefined;

export type AuthReturnPath = (typeof AUTH_RETURN_PATHS)[number];

const RETURN_LABEL: Record<AuthReturnPath, string> = {
  "/invitations/accept": "Return to invitation",
};

export function readAuthReturnPath(search?: string): AuthReturnPath | null {
  const source = search ?? (typeof window === "undefined" ? "" : window.location.search);
  const value = new URLSearchParams(source).get("returnUrl");
  if (!value) return null;
  return (AUTH_RETURN_PATHS as readonly string[]).includes(value) ? (value as AuthReturnPath) : null;
}

export function authPathWithReturn(
  path: "/login" | "/register" | "/resend-verification",
  returnPath: string | null | undefined,
): string {
  if (!returnPath) return path;
  return `${path}?returnUrl=${encodeURIComponent(returnPath)}`;
}

export function subscribeAuthReturn(listener: () => void): () => void {
  returnListeners.add(listener);
  return () => returnListeners.delete(listener);
}

export function getAuthReturnSnapshot(): AuthReturnPath | null | undefined {
  return returnSnapshot;
}

export function getAuthReturnServerSnapshot(): undefined {
  return undefined;
}

/** Reads the current URL once per visit. Undefined until this runs in the browser. */
export function captureAuthReturnPath(): AuthReturnPath | null {
  const next = readAuthReturnPath();
  if (returnSnapshot !== next) {
    returnSnapshot = next;
    for (const listener of returnListeners) listener();
  }
  return next;
}

export function resetAuthReturnForTests(): void {
  returnSnapshot = undefined;
  for (const listener of returnListeners) listener();
}

export function authReturnLabel(returnPath: string | null | undefined): string | null {
  if (!returnPath) return null;
  return (AUTH_RETURN_PATHS as readonly string[]).includes(returnPath) ? RETURN_LABEL[returnPath as AuthReturnPath] : null;
}
