import { ApiError } from "@/shared";
import { putPart, videosApi, type CreateBody, type Session, type SessionId, type Terminal, type UploadApi, type CompletePart, type PartUrl } from "../api/videos-api";
import { assertActive, fingerprint } from "./file";

export type UploadPhase = "Preparing" | "Uploading" | "Completing" | "Cancelling";
export class UploadProblem extends Error {}
export function uploadMessage(error: unknown): string {
  if (error instanceof UploadProblem) return error.message;
  if (error instanceof ApiError) {
    if (error.kind === "unauthorized") return "Your session ended. Sign in again.";
    if (error.code === "QUOTA_EXCEEDED") return "Your video storage quota is full.";
    if (error.code === "UPLOAD_LIMIT") return "Too many active uploads.";
    if (error.code === "SESSION_CLOSED") return "This session is closed or expired. Check the upload status.";
    if (error.kind === "conflict") return "The upload state changed or is being reconciled. Try again after a short wait.";
    if (error.kind === "rate-limit") return "Too many requests. Wait a minute before retrying.";
    if (error.kind === "forbidden" || error.kind === "not-found") return "This upload is unavailable.";
    if (error.status === 503) return "Video storage is temporarily unavailable. Try again later.";
    if (error.kind === "validation") return "The server rejected the upload details.";
  }
  return "The operation could not be confirmed. Check your connection and retry.";
}

export type Update = (phase: UploadPhase, bytes: number) => void;

/** One logical create, held only by the mounted, authenticated screen. */
export class UploadTask {
  private body: CreateBody | null = null;
  private key: string | null = null;
  private id: SessionId | null = null;
  private initialParts: PartUrl[] = [];
  private completeParts: CompletePart[] = [];
  private sent = false;

  constructor(private readonly file: File, private readonly title: string, private readonly description: string,
    private readonly api: UploadApi = videosApi, private readonly put = putPart) {}

  private async prepare(signal: AbortSignal) {
    if (!this.body) {
      if (!globalThis.crypto?.subtle || !globalThis.crypto.randomUUID) throw new UploadProblem("Video uploads require a secure browser with Web Crypto.");
      const hash = await fingerprint(this.file, signal);
      this.body = { title: this.title.trim(), description: this.description, declaredByteSize: String(this.file.size), mimeType: this.file.type, fileFingerprint: hash };
      this.key = crypto.randomUUID();
    }
  }

  private async identify(signal: AbortSignal) {
    await this.prepare(signal);
    assertActive(signal);
    if (!this.id) {
      this.sent = true;
      const created = await this.api.create(this.body!, this.key!, signal);
      assertActive(signal);
      this.id = { videoId: created.videoId, sessionId: created.sessionId };
      this.initialParts = created.parts;
    }
    return this.id;
  }

  async run(selected: File, signal: AbortSignal, update: Update): Promise<Terminal> {
    update("Preparing", 0);
    await this.prepare(signal);
    // Re-selecting or retrying verifies actual bytes, not name or metadata.
    if (selected.size !== this.file.size || selected.type !== this.file.type ||
      (selected !== this.file && await fingerprint(selected, signal) !== this.body!.fileFingerprint)) {
      throw new UploadProblem("Choose the original video file to resume.");
    }
    this.initialParts = [];
    const id = await this.identify(signal);
    const initial = this.initialParts;
    this.initialParts = [];
    const hash = this.body!.fileFingerprint;
    let snapshot: Session;
    try {
      snapshot = await this.api.session(id, hash, signal);
    } catch (error) {
      assertActive(signal);
      // R2 ListParts can fail after the original object was completed. The
      // backend complete endpoint reconciles this ambiguity using the same session.
      if (this.completeParts.length && error instanceof ApiError && error.status === 503) {
        update("Completing", selected.size);
        return this.api.complete(id, hash, this.completeParts, signal);
      }
      throw error;
    }
    assertActive(signal);
    if (isTerminal(snapshot)) return snapshot;
    if (snapshot.status === "COMPLETING" && this.completeParts.length === snapshot.partCount) {
      update("Completing", selected.size);
      return this.api.complete(id, hash, this.completeParts, signal);
    }
    if (!snapshot.resumable || snapshot.status !== "OPEN") {
      throw new UploadProblem("The session is not open for upload. It may be expired or awaiting server reconciliation. Check again or cancel.");
    }
    const { partSize, partCount, confirmed } = plan(snapshot, selected.size);
    this.completeParts = [];
    const missing = Array.from({ length: partCount }, (_, i) => i + 1).filter((n) => !confirmed.has(n));
    const length = (n: number) => Math.min(partSize, selected.size - (n - 1) * partSize);
    let bytes = [...confirmed.keys()].reduce((sum, n) => sum + length(n), 0);
    update("Uploading", bytes);
    // Sequential PUTs bound memory and concurrent transfers. Sign missing parts in batches.
    for (let i = 0; i < missing.length; i += 8) {
      const numbers = missing.slice(i, i + 8);
      const initialBatch = numbers.map((n) => i === 0 ? initial.find((p) => p.partNumber === n) : undefined);
      const urls = initialBatch.every((p) => p !== undefined)
        ? initialBatch as PartUrl[] : (await this.api.parts(id, hash, numbers, signal)).parts;
      assertActive(signal);
      for (const n of numbers) {
        const part = urls.find((p) => p.partNumber === n);
        if (!part || Number(part.contentLength) !== length(n)) throw new UploadProblem("The server returned an invalid upload part.");
        const start = (n - 1) * partSize;
        const etag = await this.put(part.url, selected.slice(start, start + length(n)), signal, (loaded) => update("Uploading", bytes + loaded));
        assertActive(signal);
        if (!etag.trim() || etag.length > 1024) throw new UploadProblem("The storage response did not confirm the part.");
        confirmed.set(n, etag);
        bytes += length(n);
        update("Uploading", bytes);
      }
    }
    this.completeParts = [...confirmed].sort(([a], [b]) => a - b).map(([partNumber, etag]) => ({ partNumber, etag }));
    if (this.completeParts.length !== partCount) throw new UploadProblem("Not all parts are confirmed.");
    update("Completing", selected.size);
    return this.api.complete(id, hash, this.completeParts, signal);
  }

  async cancel(signal: AbortSignal): Promise<Terminal | null> {
    if (!this.sent) return null; // No request was sent.
    const id = await this.identify(signal); // same idempotency key if create response was lost
    this.initialParts = [];
    try {
      const snapshot = await this.api.session(id, this.body!.fileFingerprint, signal);
      assertActive(signal);
      if (isTerminal(snapshot)) return snapshot;
    } catch (error) {
      assertActive(signal);
      // A failed ListParts read must not prevent a user-requested abort.
      if (!(error instanceof ApiError && error.status === 503)) throw error;
    }
    return this.api.abort(id, signal);
  }
}

export function isTerminal(result: Terminal) {
  return ["COMPLETED", "ABORTED", "EXPIRED", "FAILED"].includes(result.status);
}

function plan(snapshot: Session, size: number) {
  const partSize = Number(snapshot.partSize);
  const partCount = snapshot.partCount;
  if (Number(snapshot.declaredByteSize) !== size || !Number.isSafeInteger(partSize) || partSize <= 0 ||
      partCount !== Math.ceil(size / partSize) || partCount > 128) throw new UploadProblem("The server upload plan does not match the selected file.");
  const confirmed = new Map<number, string>();
  for (const part of snapshot.confirmedParts) {
    const n = part.partNumber;
    if (!Number.isInteger(n) || n < 1 || n > partCount || confirmed.has(n) ||
        Number(part.size) !== Math.min(partSize, size - (n - 1) * partSize) || !part.etag.trim() || part.etag.length > 1024) {
      throw new UploadProblem("The server returned invalid confirmed parts.");
    }
    confirmed.set(n, part.etag);
  }
  return { partSize, partCount, confirmed };
}
