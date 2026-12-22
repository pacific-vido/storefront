export const API_PATHS = {
  register: "/api/auth/register",
  login: "/api/auth/login",
  refresh: "/api/auth/refresh",
  logout: "/api/auth/logout",
  me: "/api/auth/me",
  verifyEmail: "/api/auth/verify-email",
  resendVerification: "/api/auth/resend-verification",
  forgotPassword: "/api/auth/forgot-password",
  resetPassword: "/api/auth/reset-password",
  changePassword: "/api/auth/change-password",
  updateProfile: "/api/users/me",
  adminUsers: "/api/admin/users",
  rooms: "/api/rooms",
  videos: "/api/videos",
} as const;

/** Auth routes that must not carry a Bearer access token or trigger refresh. */
export const ANONYMOUS_API_PATHS: ReadonlySet<string> = new Set([
  API_PATHS.register,
  API_PATHS.login,
  API_PATHS.refresh,
  API_PATHS.logout,
  API_PATHS.verifyEmail,
  API_PATHS.resendVerification,
  API_PATHS.forgotPassword,
  API_PATHS.resetPassword,
]);
