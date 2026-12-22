export const MAX_VIDEO_BYTES = 2 * 1024 ** 3;
export const VIDEO_MIMES = ["video/mp4", "video/quicktime", "video/webm"] as const;
const DIGEST_CHUNK = 4 * 1024 ** 2;

export function validateVideo(file: File | null, title: string, description: string): string | null {
  if (!file) return "Choose a video file.";
  if (!VIDEO_MIMES.some((mime) => mime === file.type)) return "Choose an MP4, MOV or WebM video with a supported file type.";
  if (file.size < 1 || file.size > MAX_VIDEO_BYTES) return "Video size must be between 1 byte and 2 GiB.";
  if (!title.trim() || title.trim().length > 200) return "Enter a title of 1–200 characters.";
  if (description.length > 5000) return "Description must be at most 5,000 characters.";
  return null;
}

export function assertActive(signal: AbortSignal) {
  if (signal.aborted) throw new Error("Interrupted");
}

/** PV fingerprint v1: SHA-256 of ASCII domain/version, decimal size and ordered
 *  fixed-width SHA-256 chunk digests. Native Web Crypto, at most 4 MiB of file data. */
export async function fingerprint(file: Blob, signal: AbortSignal): Promise<string> {
  if (!globalThis.crypto?.subtle || !globalThis.crypto.randomUUID) {
    throw new Error("Video uploads require a secure browser with Web Crypto.");
  }
  const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
  const digests: string[] = [];
  for (let offset = 0; offset < file.size; offset += DIGEST_CHUNK) {
    assertActive(signal);
    const bytes = await file.slice(offset, offset + DIGEST_CHUNK).arrayBuffer();
    assertActive(signal);
    digests.push(hex(await crypto.subtle.digest("SHA-256", bytes)));
  }
  assertActive(signal);
  const result = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`pv-file-v1:${file.size}:${digests.join("")}`));
  assertActive(signal);
  return hex(result);
}
