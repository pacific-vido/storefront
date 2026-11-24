/**
 * Working product name. Pacificvido is not a final brand decision.
 * Change the name here only.
 */
/**
 * Origin of the Nest API, from NEXT_PUBLIC_API_URL.
 * Only http(s) origins are accepted. Paths, usernames, and passwords are ignored.
 */
export function publicApiBaseUrl(): string | null {
  const value = process.env.NEXT_PUBLIC_API_URL;
  if (typeof value !== "string" || value.trim() === "") return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "") return null;
  return url.origin;
}

export const appConfig = {
  name: "Pacificvido",
  slug: "pacific-vido",
  description: "Public videos and private rooms. Share with the people you choose.",
  /**
   * CC0 flower clip distributed with the MDN interactive examples.
   * Every ready demo video points at this one file. Uploads are not stored.
   */
  sampleVideoUrl: "/samples/cc0-flower.mp4",
} as const;
