export function createSingleFlight<T>() {
  let inflight: Promise<T> | null = null;

  return {
    run(task: () => Promise<T>): Promise<T> {
      if (inflight) return inflight;
      const pending = task().finally(() => {
        if (inflight === pending) inflight = null;
      });
      inflight = pending;
      return pending;
    },
    reset(): void {
      inflight = null;
    },
  };
}
