/**
 * Access JWT for the current tab. Never written to localStorage, sessionStorage,
 * cookies, or BroadcastChannel. A full page load starts empty and restores
 * through the httpOnly refresh cookie.
 */
let accessToken: string | null = null;

export function isAccessTokenShape(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 4_096 && !/\s/.test(value);
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  if (token === null) {
    accessToken = null;
    return;
  }
  if (!isAccessTokenShape(token)) {
    accessToken = null;
    return;
  }
  accessToken = token;
}
