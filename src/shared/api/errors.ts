export type ApiErrorKind =
  | "unconfigured"
  | "network"
  | "timeout"
  | "unauthorized"
  | "forbidden"
  | "validation"
  | "not-found"
  | "conflict"
  | "rate-limit"
  | "server";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  /** Short public API message. Screens choose their own copy instead of rendering this. */
  readonly serverMessage: string | null;
  /** Machine-readable API code such as LAST_ACTIVE_SUPER_ADMIN. Never a stack trace. */
  readonly code: string | null;

  constructor(
    kind: ApiErrorKind,
    status: number | null = null,
    serverMessage: string | null = null,
    code: string | null = null,
  ) {
    super(kind);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.serverMessage = serverMessage;
    this.code = code;
  }
}

export function kindForStatus(status: number): ApiErrorKind {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 400 || status === 422) return "validation";
  if (status === 404) return "not-found";
  if (status === 409) return "conflict";
  if (status === 429) return "rate-limit";
  return "server";
}
