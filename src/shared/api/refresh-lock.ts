/** Shared by every tab on this origin. Do not put a token in the name. */
export const REFRESH_LOCK_NAME = "pacificvido-auth-refresh";

type LockRequest = <T>(
  name: string,
  options: { mode: "exclusive" },
  callback: () => Promise<T>,
) => Promise<T>;

function browserLock(): LockRequest | null {
  const navigatorRef = globalThis.navigator as { locks?: { request?: LockRequest } } | undefined;
  const locks = navigatorRef?.locks;
  const request = locks?.request;
  if (!locks || typeof request !== "function") return null;
  return request.bind(locks);
}

/**
 * Runs `task` while this tab holds the refresh lock.
 * Without Web Locks the task runs immediately. Same-tab single-flight still
 * applies, but two tabs can refresh at once and the API will revoke the family.
 */
export async function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  const request = browserLock();
  if (!request) return task();
  return request(REFRESH_LOCK_NAME, { mode: "exclusive" }, task);
}
