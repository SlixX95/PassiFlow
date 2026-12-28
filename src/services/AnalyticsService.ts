// Coalesce bursts of local writes without dropping a change during a SQLite read.
export function subscribeToAnalyticsRefresh(refresh: () => void | Promise<void>): () => void {
  let disposed = false;
  let running = false;
  let pending = false;
  const request = async () => {
    if (disposed) return;
    if (running) {
      pending = true;
      return;
    }
    running = true;
    try {
      do {
        pending = false;
        try {
          await refresh();
        } catch (error) {
          console.error("Refreshing analytics failed:", error);
        }
      } while (!disposed && pending);
    } finally {
      running = false;
    }
  };
  const unsubscribe = window.electronAPI.onAnalyticsChanged?.(request);
  void request();
  return () => {
    disposed = true;
    unsubscribe?.();
  };
}
