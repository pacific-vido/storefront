import { API_PATHS, apiRequest, type ApiRequestOptions } from "@/shared";
import { assertActive } from "../model/file";

export type ProcessingStatus = "UPLOADING" | "PROCESSING" | "READY" | "FAILED";
export type SessionStatus = "INITIALIZING" | "OPEN" | "COMPLETING" | "ABORTING" | "COMPLETED" | "ABORTED" | "EXPIRED" | "FAILED";
export interface Video {
  videoId: string; title: string; description: string; visibility: string;
  processingStatus: ProcessingStatus; failureCode: string | null; createdAt: string; byteSize: string | null;
}
export interface VideoPage { items: Video[]; pageInfo: { page: number; limit: number; total: number; totalPages: number } }
export interface SessionId { videoId: string; sessionId: string }
export interface Terminal extends SessionId { status: SessionStatus; processingStatus: ProcessingStatus; failureCode: string | null }
export interface PartUrl { partNumber: number; url: string; contentLength: string }
export interface ConfirmedPart { partNumber: number; etag: string; size: string }
export interface Session extends Terminal {
  declaredByteSize: string; partSize: string; partCount: number; expiresAt: string;
  resumable: boolean; confirmedParts: ConfirmedPart[]; confirmedByteSize: string; progress: string;
}
export interface Created extends Terminal { partSize: string; partCount: number; expiresAt: string; parts: PartUrl[] }
export interface CreateBody { title: string; description: string; declaredByteSize: string; mimeType: string; fileFingerprint: string }
export type CompletePart = Pick<ConfirmedPart, "partNumber" | "etag">;
const root = API_PATHS.videos;
const path = (id: SessionId) => `${root}/${encodeURIComponent(id.videoId)}/uploads/${encodeURIComponent(id.sessionId)}`;

async function request<T>(url: string, signal: AbortSignal, options: ApiRequestOptions = {}): Promise<T> {
  assertActive(signal);
  const result = await apiRequest(url, { ...options, signal, timeoutMs: 60_000 });
  assertActive(signal);
  return result.body as T;
}

export const videosApi = {
  list: (page: number, signal: AbortSignal) => request<VideoPage>(`${root}?page=${page}&limit=20`, signal),
  create: (json: CreateBody, key: string, signal: AbortSignal) =>
    request<Created>(root, signal, { method: "POST", json, idempotencyKey: key }),
  session: (id: SessionId, hash: string, signal: AbortSignal) =>
    request<Session>(`${path(id)}?fileFingerprint=${encodeURIComponent(hash)}`, signal),
  parts: (id: SessionId, hash: string, partNumbers: number[], signal: AbortSignal) =>
    request<{ parts: PartUrl[] }>(`${path(id)}/parts`, signal, { method: "POST", json: { fileFingerprint: hash, partNumbers } }),
  complete: (id: SessionId, hash: string, parts: CompletePart[], signal: AbortSignal) =>
    request<Terminal>(`${path(id)}/complete`, signal, { method: "POST", json: { fileFingerprint: hash, parts } }),
  abort: (id: SessionId, signal: AbortSignal) =>
    request<Terminal>(`${path(id)}/abort`, signal, { method: "POST" }),
};

export type UploadApi = typeof videosApi;

/** No request headers, cookies or API token are added to the R2 PUT. */
export function putPart(url: string, blob: Blob, signal: AbortSignal, progress: (bytes: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    assertActive(signal);
    if (new URL(url).protocol !== "https:") return reject(new Error("Invalid upload URL."));
    const xhr = new XMLHttpRequest();
    const fail = () => reject(new Error("Part upload interrupted. Resume to check stored parts."));
    const abort = () => { xhr.abort(); fail(); };
    xhr.open("PUT", url);
    xhr.withCredentials = false;
    xhr.timeout = 180_000;
    xhr.upload.onprogress = (event) => progress(Math.min(event.loaded, blob.size));
    xhr.onload = () => {
      const etag = xhr.getResponseHeader("ETag");
      if (xhr.status >= 200 && xhr.status < 300 && etag?.trim() && etag.length <= 1024) resolve(etag);
      else fail();
    };
    xhr.onerror = fail;
    xhr.ontimeout = fail;
    xhr.onabort = fail;
    xhr.onloadend = () => signal.removeEventListener("abort", abort);
    signal.addEventListener("abort", abort, { once: true });
    try { xhr.send(blob); } catch { signal.removeEventListener("abort", abort); fail(); }
  });
}
