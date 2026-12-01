export type ApiErrorKind =
  | "unconfigured"
  | "network"
  | "timeout"
  | "unauthorized"
  | "forbidden"
  | "validation"
  | "conflict"
  | "rate-limit"
  | "server";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  /** Short public API message. Screens choose their own copy instead of rendering this. */
  readonly serverMessage: string | null;

  constructor(kind: ApiErrorKind, status: number | null = null, serverMessage: string | null = null) {
    super(kind);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.serverMessage = serverMessage;
  }
}

export function kindForStatus(status: number): ApiErrorKind {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 400 || status === 422) return "validation";
  if (status === 409) return "conflict";
  if (status === 429) return "rate-limit";
  return "server";
}
