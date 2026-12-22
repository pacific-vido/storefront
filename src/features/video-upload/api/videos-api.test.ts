import { afterEach, expect, it, vi } from "vitest";
import { setAccessToken } from "@/shared";
import { videosApi } from "./videos-api";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); setAccessToken(null); });
it("uses authenticated API paths, UUID header, and exact DTOs", async () => {
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
  setAccessToken("test-token");
  const fetchMock = vi.fn<(url: URL, options: RequestInit) => Promise<Response>>(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  const signal = new AbortController().signal;
  const body = { title: "Test", description: "", declaredByteSize: "6", mimeType: "video/mp4", fileFingerprint: "a".repeat(64) };
  const id = { videoId: "v", sessionId: "s" };
  await videosApi.create(body, "test-key", signal);
  await videosApi.session(id, body.fileFingerprint, signal);
  await videosApi.parts(id, body.fileFingerprint, [2], signal);
  await videosApi.complete(id, body.fileFingerprint, [{ partNumber: 2, etag: '"tag"' }], signal);
  await videosApi.abort(id, signal);
  await videosApi.list(2, signal);
  const calls = fetchMock.mock.calls;
  expect(calls.map(([url]) => url.pathname)).toEqual(["/api/videos", "/api/videos/v/uploads/s", "/api/videos/v/uploads/s/parts", "/api/videos/v/uploads/s/complete", "/api/videos/v/uploads/s/abort", "/api/videos"]);
  expect(new Headers(calls[0]![1].headers).get("Idempotency-Key")).toBe("test-key");
  expect(new Headers(calls[0]![1].headers).get("Authorization")).toBe("Bearer test-token");
  expect(JSON.parse(String(calls[0]![1].body))).toEqual(body);
  expect(calls[1]![0].searchParams.get("fileFingerprint")).toBe(body.fileFingerprint);
  expect(JSON.parse(String(calls[2]![1].body))).toEqual({ fileFingerprint: body.fileFingerprint, partNumbers: [2] });
  expect(JSON.parse(String(calls[3]![1].body))).toEqual({ fileFingerprint: body.fileFingerprint, parts: [{ partNumber: 2, etag: '"tag"' }] });
  expect(calls[4]![1].method).toBe("POST");
  expect(calls[5]![0].searchParams.get("page")).toBe("2");
});

it("PUTs directly with no credentials or custom headers and rejects a missing ETag", async () => {
  const { putPart } = await import("./videos-api");
  const blob = new Blob(["test"]);
  let etag: string | null = '"exact"';
  const open = vi.fn();
  const setRequestHeader = vi.fn();
  class FakeXhr {
    withCredentials = true;
    timeout = 0;
    status = 200;
    upload: { onprogress?: (event: { loaded: number }) => void } = {};
    onload?: () => void;
    onloadend?: () => void;
    open = open;
    setRequestHeader = setRequestHeader;
    getResponseHeader = (name: string) => name === "ETag" ? etag : null;
    send = (body: Blob) => {
      expect(body).toBe(blob);
      expect(this.withCredentials).toBe(false);
      this.upload.onprogress?.({ loaded: 2 });
      this.onload?.();
      this.onloadend?.();
    };
    abort = vi.fn();
  }
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
  const progress = vi.fn();
  expect(await putPart("https://storage.invalid/part", blob, new AbortController().signal, progress)).toBe('"exact"');
  expect(open).toHaveBeenCalledWith("PUT", "https://storage.invalid/part");
  expect(setRequestHeader).not.toHaveBeenCalled();
  expect(progress).toHaveBeenCalledWith(2);
  etag = null;
  await expect(putPart("https://storage.invalid/part", blob, new AbortController().signal, progress)).rejects.toThrow();
});
