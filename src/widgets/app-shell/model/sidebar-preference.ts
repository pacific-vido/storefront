/** UI preference only. Never store tokens, profiles, or roles here. */
export const SIDEBAR_COLLAPSED_KEY = "pacificvido-sidebar-collapsed";

type Listener = () => void;

let collapsed = false;
let hydrated = false;
const listeners = new Set<Listener>();
let storageBound = false;

function readStored(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeStored(next: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
  } catch {
    // Preference only. Ignore private mode and blocked storage.
  }
}

function publish(): void {
  for (const listener of listeners) listener();
}

function bindStorage(): void {
  if (storageBound || typeof window === "undefined") return;
  storageBound = true;
  window.addEventListener("storage", (event) => {
    if (event.key !== null && event.key !== SIDEBAR_COLLAPSED_KEY) return;
    collapsed = readStored();
    hydrated = true;
    publish();
  });
}

function ensureClientValue(): void {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  collapsed = readStored();
}

export function subscribeSidebarCollapsed(listener: Listener): () => void {
  bindStorage();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSidebarCollapsed(): boolean {
  ensureClientValue();
  return collapsed;
}

/** Server and hydration snapshot. The saved preference is applied after hydration. */
export function getServerSidebarCollapsed(): boolean {
  return false;
}

export function setSidebarCollapsed(next: boolean): void {
  collapsed = next;
  hydrated = true;
  writeStored(next);
  publish();
}

export function resetSidebarPreferenceForTests(): void {
  collapsed = false;
  hydrated = false;
  listeners.clear();
}
