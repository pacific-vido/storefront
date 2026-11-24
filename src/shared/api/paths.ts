export const API_PATHS = {
  register: "/api/auth/register",
  login: "/api/auth/login",
  refresh: "/api/auth/refresh",
  logout: "/api/auth/logout",
  me: "/api/auth/me",
} as const;

/** Auth routes that must not carry a Bearer access token. */
export const ANONYMOUS_API_PATHS: ReadonlySet<string> = new Set([
  API_PATHS.register,
  API_PATHS.login,
  API_PATHS.refresh,
  API_PATHS.logout,
]);
