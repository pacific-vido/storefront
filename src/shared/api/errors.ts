export type ApiErrorKind =
  | "unconfigured"
  | "network"
  | "timeout"
  | "unauthorized"
  | "forbidden"
  | "validation"
  | "rate-limit"
  | "server";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;

  constructor(kind: ApiErrorKind, status: number | null = null) {
    super(kind);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
  }
}

export function kindForStatus(status: number): ApiErrorKind {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 400 || status === 422) return "validation";
  if (status === 429) return "rate-limit";
  return "server";
}
