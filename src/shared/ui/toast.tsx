"use client";

import { useSyncExternalStore } from "react";

export const TOAST_DURATION_MS = 5000;

type ToastTone = "status" | "alert";

type ToastItem = {
  id: number;
  message: string;
  tone: ToastTone;
};

export type ToastHandle = { id: number | null };

const emptyToasts: ToastItem[] = [];
let items: ToastItem[] = emptyToasts;
let nextId = 1;
const listeners = new Set<() => void>();
const timers = new Map<number, number>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function notify(message: string, tone: ToastTone = "status"): number {
  const id = nextId;
  nextId += 1;
  items = [...items, { id, message, tone }];
  emit();
  const timer = window.setTimeout(() => dismissToast(id), TOAST_DURATION_MS);
  timers.set(id, timer);
  return id;
}

export function dismissToast(id: number): void {
  const timer = timers.get(id);
  if (timer !== undefined) {
    window.clearTimeout(timer);
    timers.delete(id);
  }
  if (!items.some((item) => item.id === id)) return;
  items = items.filter((item) => item.id !== id);
  emit();
}

export function clearToasts(): void {
  for (const timer of timers.values()) window.clearTimeout(timer);
  timers.clear();
  if (items.length === 0) return;
  items = emptyToasts;
  emit();
}

export function showToast(handle: ToastHandle, message: string, tone: ToastTone = "status"): void {
  if (handle.id !== null) dismissToast(handle.id);
  handle.id = notify(message, tone);
}

export function hideToast(handle: ToastHandle): void {
  if (handle.id === null) return;
  dismissToast(handle.id);
  handle.id = null;
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToasts(): ToastItem[] {
  return items;
}

export function getServerToasts(): ToastItem[] {
  return emptyToasts;
}

export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, getServerToasts);
  if (toasts.length === 0) return null;

  return (
    <div
      aria-label="Notifications"
      role="region"
      className="pointer-events-none fixed top-4 right-4 z-[60] flex w-[min(100%-2rem,22rem)] flex-col gap-2"
    >
      {toasts.map((toast) => (
        <p
          key={toast.id}
          role={toast.tone === "alert" ? "alert" : "status"}
          className={
            toast.tone === "alert"
              ? "pointer-events-auto rounded-xl border border-destructive/30 bg-card px-3 py-2 text-sm text-destructive shadow-lg"
              : "pointer-events-auto rounded-xl border border-border bg-card px-3 py-2 text-sm text-card-foreground shadow-lg"
          }
        >
          {toast.message}
        </p>
      ))}
    </div>
  );
}
