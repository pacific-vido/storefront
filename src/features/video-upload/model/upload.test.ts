import { describe, expect, it, vi } from "vitest";
import { fingerprint, validateVideo } from "./file";
import { UploadTask } from "./upload";
import type { Created, Session, Terminal, UploadApi } from "../api/videos-api";

const file = new File(["abcdef"], "sample.mp4", { type: "video/mp4" });
const signal = () => new AbortController().signal;
const terminal: Terminal = { videoId: "video", sessionId: "session", status: "COMPLETED", processingStatus: "PROCESSING", failureCode: null };
function fixture(size = 3) {
  const parts = Array.from({ length: Math.ceil(file.size / size) }, (_, i) => ({
    partNumber: i + 1, url: `https://storage.invalid/part-${i + 1}`, contentLength: String(Math.min(size, file.size - i * size)),
  }));
  const created: Created = { ...terminal, status: "OPEN", processingStatus: "UPLOADING", partSize: String(size), partCount: parts.length, expiresAt: "2099-01-01", parts };
  const snapshot: Session = { ...created, declaredByteSize: String(file.size), resumable: true, confirmedParts: [], confirmedByteSize: "0", progress: "0.0000" };
  const api = {
    list: vi.fn<UploadApi["list"]>(),
    create: vi.fn<UploadApi["create"]>().mockResolvedValue(created),
    session: vi.fn<UploadApi["session"]>().mockResolvedValue(snapshot),
    parts: vi.fn<UploadApi["parts"]>().mockImplementation(async (_id, _hash, numbers) => ({ parts: parts.filter((part) => numbers.includes(part.partNumber)) })),
    complete: vi.fn<UploadApi["complete"]>().mockResolvedValue(terminal),
    abort: vi.fn<UploadApi["abort"]>().mockResolvedValue({ ...terminal, status: "ABORTED", processingStatus: "FAILED" }),
  };
  const put = vi.fn(async (_url: string, blob: Blob, _sig: AbortSignal, progress: (bytes: number) => void) => {
    progress(blob.size - 1);
    return '"etag"';
  });
  return { api, put, snapshot, task: new UploadTask(file, " Title ", "", api, put) };
}

describe("video upload", () => {
  it("validates supported MIME, size and metadata and fingerprints actual content", async () => {
    expect(validateVideo(file, " title ", "")).toBeNull();
    expect(validateVideo(file, " ", "")).toBeTruthy();
    expect(validateVideo(new File([], "x", { type: "video/mp4" }), "title", "")).toBeTruthy();
    expect(validateVideo(new File(["x"], "x", { type: "text/plain" }), "title", "")).toBeTruthy();
    expect(validateVideo(file, "x".repeat(201), "")).toBeTruthy();
    expect(validateVideo(file, "x", "x".repeat(5001))).toBeTruthy();
    const hash = await fingerprint(file, signal());
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await fingerprint(new File(["abcdef"], "renamed"), signal())).toBe(hash);
    expect(await fingerprint(new File(["abcdeg"], "sample.mp4"), signal())).not.toBe(hash);
  });

  it.each([6, 4, 3])("uploads exact part bytes (%i byte parts), reports progress and completes with ETags", async (size) => {
    const { task, api, put } = fixture(size);
    const update = vi.fn();
    const result = await task.run(file, signal(), update);
    expect(result.processingStatus).toBe("PROCESSING");
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ title: "Title", declaredByteSize: "6", mimeType: "video/mp4", fileFingerprint: expect.stringMatching(/^[0-9a-f]{64}$/) }), expect.stringMatching(/^[a-f0-9-]{36}$/), expect.any(AbortSignal));
    expect(put.mock.calls.map((call) => call[1].size)).toEqual(size === 6 ? [6] : size === 4 ? [4, 2] : [3, 3]);
    expect(await put.mock.calls[0]![1].text()).toBe("abcdef".slice(0, size));
    expect(api.complete.mock.calls[0]![2]).toEqual(Array.from({ length: Math.ceil(6 / size) }, (_, i) => ({ partNumber: i + 1, etag: '"etag"' })));
    expect(update).toHaveBeenCalledWith("Uploading", size - 1);
    expect(update).toHaveBeenLastCalledWith("Completing", 6);
  });

  it("recovers lost create response with the same key and resumes only server-confirmed missing parts", async () => {
    const { task, api, put, snapshot } = fixture();
    api.create.mockRejectedValueOnce(new Error("lost response"));
    await expect(task.run(file, signal(), vi.fn())).rejects.toThrow();
    api.session.mockResolvedValueOnce({ ...snapshot, confirmedParts: [{ partNumber: 1, size: "3", etag: '"confirmed"' }], confirmedByteSize: "3" });
    await task.run(file, signal(), vi.fn());
    expect(api.create.mock.calls[0]![1]).toBe(api.create.mock.calls[1]![1]);
    expect(put).toHaveBeenCalledTimes(1);
    expect(put.mock.calls[0]![0]).toContain("part-2");
    expect(api.complete.mock.calls[0]![2][0]).toEqual({ partNumber: 1, etag: '"confirmed"' });
  });

  it("does not complete without an ETag; retries with renewed URLs and no duplicate create", async () => {
    const { task, api, put, snapshot } = fixture();
    put.mockResolvedValueOnce('"first"').mockResolvedValueOnce("");
    await expect(task.run(file, signal(), vi.fn())).rejects.toThrow();
    expect(api.complete).not.toHaveBeenCalled();
    api.session.mockResolvedValueOnce({ ...snapshot, confirmedParts: [{ partNumber: 1, size: "3", etag: '"first"' }], confirmedByteSize: "3" });
    await task.run(file, signal(), vi.fn());
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.parts.mock.calls[0]![2]).toEqual([2]);
  });

  it("refuses a different file and never transfers an expired session", async () => {
    const { task, api, put, snapshot } = fixture();
    api.session.mockResolvedValue({ ...snapshot, resumable: false });
    await expect(task.run(file, signal(), vi.fn())).rejects.toThrow(/not open/);
    await expect(task.run(new File(["abcdeg"], "sample.mp4", { type: "video/mp4" }), signal(), vi.fn())).rejects.toThrow(/original/);
    expect(put).not.toHaveBeenCalled();
  });

  it("reconciles cancellation using the original operation and reports only server outcome", async () => {
    const { task, api, put } = fixture();
    put.mockRejectedValueOnce(new Error("interrupted"));
    await expect(task.run(file, signal(), vi.fn())).rejects.toThrow();
    api.abort.mockRejectedValueOnce(new Error("lost response"));
    await expect(task.cancel(signal())).rejects.toThrow();
    expect((await task.cancel(signal()))?.status).toBe("ABORTED");
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.complete).not.toHaveBeenCalled();
  });

  it("stops stale transfers after abort even if a mock ignores the signal", async () => {
    const { task, api, put } = fixture();
    const controller = new AbortController();
    put.mockImplementationOnce(async () => { controller.abort(); return '"etag"'; });
    await expect(task.run(file, controller.signal, vi.fn())).rejects.toThrow();
    expect(put).toHaveBeenCalledTimes(1);
    expect(api.complete).not.toHaveBeenCalled();
  });

  it("reconciles lost complete response without re-uploading completed parts", async () => {
    const { task, api, put } = fixture();
    api.complete.mockRejectedValueOnce(new Error("lost response"));
    await expect(task.run(file, signal(), vi.fn())).rejects.toThrow();
    api.session.mockResolvedValueOnce({ ...terminal } as Session);
    expect(await task.run(file, signal(), vi.fn())).toEqual(terminal);
    expect(put).toHaveBeenCalledTimes(2);
  });
});

it("retries complete with saved ETags when R2 no longer lists parts", async () => {
  const { ApiError } = await import("@/shared");
  const { task, api, put } = fixture();
  api.complete.mockRejectedValueOnce(new Error("lost response"));
  await expect(task.run(file, signal(), vi.fn())).rejects.toThrow();
  api.session.mockRejectedValueOnce(new ApiError("server", 503));
  expect(await task.run(file, signal(), vi.fn())).toEqual(terminal);
  expect(api.complete.mock.calls[1]![2]).toEqual(api.complete.mock.calls[0]![2]);
  expect(put).toHaveBeenCalledTimes(2);
});
